
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { showError } from '../services/dialogs';
import { db } from '../services/store';
import { Stripboard, Scene, Project, ProductionElement } from '../types';
import { Button } from '../components/Button';
import { PlanAccordionItem } from '../components/PlanAccordionItem';
import { ConfirmationModal } from '../components/ConfirmationModal';
import { FileText, SquarePen } from 'lucide-react';

export const StripboardView: React.FC = () => {
    const navigate = useNavigate();
    const [boards, setBoards] = useState<Stripboard[]>([]);
    const [scenes, setScenes] = useState<Record<string, Scene>>({});
    const [elements, setElements] = useState<ProductionElement[]>([]);
    const [loading, setLoading] = useState(true);
    const [openBoardId, setOpenBoardId] = useState<string | null>(null);
    const [project, setProject] = useState<Project | null>(null);
    const [boardToDelete, setBoardToDelete] = useState<string | null>(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        const pid = localStorage.getItem('currentProjectId');
        if (!pid) return navigate('/projects');

        try {
            const [fetchedBoards, projectScenes, projects, projectElements] = await Promise.all([
                db.getStripboards(pid),
                db.getProjectScenes(pid),
                db.getProjects(),
                db.getElements(pid)
            ]);
            
            const currentProject = projects.find(p => p.id === pid) || null;
            setProject(currentProject);

            const sceneMap: Record<string, Scene> = {};
            projectScenes.forEach(s => sceneMap[s.id] = s);
            setScenes(sceneMap);
            setBoards(fetchedBoards);
            // A single plan is the common case: open it straight away.
            if (fetchedBoards.length === 1) setOpenBoardId(fetchedBoards[0].id);
            setElements(projectElements);
        } catch (error) {
            console.error("Failed to load data", error);
            void showError("Non riesco a leggere i piani di questo progetto. Ricarica la pagina.");
        } finally {
            setLoading(false);
        }
    };

    const handleBoardUpdate = (updatedBoard: Stripboard) => {
        setBoards(prev => prev.map(b => b.id === updatedBoard.id ? updatedBoard : b));
    };

    const handleSceneUpdate = async (updatedScene: Scene) => {
        setScenes(prev => ({
            ...prev,
            [updatedScene.id]: updatedScene
        }));
        const pid = localStorage.getItem('currentProjectId');
        if (pid) {
            const projectElements = await db.getElements(pid);
            setElements(projectElements);
        }
    };

    const handleDeleteRequest = (boardId: string) => {
        setBoardToDelete(boardId);
    };

    const handleElementDeleted = async (elementId: string) => {
        const pid = localStorage.getItem('currentProjectId');
        if (!pid) return;

        // Delete from DB
        await db.deleteElement(pid, elementId);

        // Update local state
        setElements(prev => prev.filter(e => e.id !== elementId));
        
        // Update local scenes state
        setScenes(prev => {
            const newScenes = { ...prev };
            Object.keys(newScenes).forEach(key => {
                const s = newScenes[key];
                if (s.elementIds && s.elementIds.includes(elementId)) {
                    newScenes[key] = {
                        ...s,
                        elementIds: s.elementIds.filter(id => id !== elementId)
                    };
                }
            });
            return newScenes;
        });
    };

    const confirmDelete = async () => {
        const pid = localStorage.getItem('currentProjectId');
        if (pid && boardToDelete) {
            await db.deleteStripboard(pid, boardToDelete);
            setBoards(prev => prev.filter(b => b.id !== boardToDelete));
            setBoardToDelete(null);
        }
    };

    if (loading) {
        return (
            <div className="space-y-4">
                <div className="h-8 bg-gray-200 dark:bg-gray-800 rounded w-1/3 animate-pulse"></div>
                <div className="h-20 bg-gray-200 dark:bg-gray-800 rounded-xl animate-pulse"></div>
                <div className="h-20 bg-gray-200 dark:bg-gray-800 rounded-xl animate-pulse"></div>
            </div>
        );
    }

    if (boards.length === 0) {
        return (
            <div className="flex flex-col gap-6">
                <header className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">{project?.name || 'Progetto'}</span>
                    <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">Piano di lavorazione</h1>
                </header>
                <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 p-6 sm:p-8 flex flex-col gap-5">
                    {/* Empty stripboard preview in the standard strip colours */}
                    <div className="flex flex-col gap-1.5 max-w-sm" aria-hidden="true">
                        <span className="h-3 rounded-sm border bg-strip-int-day border-strip-int-day-b" />
                        <span className="h-3 w-4/5 rounded-sm border bg-strip-ext-day border-strip-ext-day-b" />
                        <span className="h-3 w-3/5 rounded-sm border bg-strip-int-night border-strip-int-night-b" />
                        <span className="h-2 rounded-sm bg-gray-900 dark:bg-gray-100" />
                    </div>
                    <div>
                        <h2 className="text-xl font-extrabold text-gray-900 dark:text-white mb-1">Nessun piano ancora</h2>
                        <p className="text-sm text-gray-600 dark:text-gray-400">Importa la sceneggiatura: le scene diventano strisce colorate da distribuire nelle giornate di ripresa.</p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                        <Button onClick={() => navigate('/script')} className="h-12 px-5 flex items-center justify-center gap-2">
                            <FileText size={18} aria-hidden="true" /> Importa sceneggiatura
                        </Button>
                        <Button variant="secondary" onClick={() => navigate('/stripboard/manual/create')} className="h-12 px-5 flex items-center justify-center gap-2">
                            <SquarePen size={18} aria-hidden="true" /> Crea a mano
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">{project?.name || 'Progetto'}</span>
                <h1 className="text-3xl font-extrabold tracking-tight text-gray-900 dark:text-white">Piano di lavorazione</h1>
            </header>

            <div className="space-y-4">
                {boards.map(board => (
                    <PlanAccordionItem
                        key={board.id}
                        board={board}
                        scenes={scenes}
                        elements={elements}
                        isOpen={openBoardId === board.id}
                        onToggle={() => setOpenBoardId(openBoardId === board.id ? null : board.id)}
                        onUpdate={handleBoardUpdate}
                        onSceneUpdate={handleSceneUpdate}
                        onDelete={() => handleDeleteRequest(board.id)}
                        onElementDeleted={handleElementDeleted}
                        projectName={project?.name}
                        project={project || undefined}
                    />
                ))}
            </div>

            <ConfirmationModal
                isOpen={!!boardToDelete}
                title="Attenzione"
                message="Stai per cancellare definitivamente questo piano di lavorazione. Vuoi continuare?"
                onConfirm={confirmDelete}
                onCancel={() => setBoardToDelete(null)}
            />
        </div>
    );
};

