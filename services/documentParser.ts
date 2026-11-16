import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  extractCrewFromPositionedPages,
  ParsedCrewMember,
  PositionedText,
} from './crewTableParser';

// Same worker file as localScriptAnalysis, so the build ships a single copy.
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const isPdf = (file: File) => (
  file.type === 'application/pdf'
  || file.name.toLowerCase().endsWith('.pdf')
);

const MAX_FILE_BYTES = 25 * 1024 * 1024;

const parsePdf = async (file: File): Promise<ParsedCrewMember[]> => {
  if (file.size > MAX_FILE_BYTES) throw new Error('Il file supera 25 MB.');
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pages: PositionedText[][] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const positionedItems = textContent.items.flatMap(item => {
      if (!('str' in item) || !item.str.trim()) return [];
      return [{
        text: item.str,
        x: item.transform[4],
        y: item.transform[5],
        height: item.height,
      }];
    });
    pages.push(positionedItems);
  }

  return extractCrewFromPositionedPages(pages);
};

export const parseDocumentLocally = async (file: File): Promise<ParsedCrewMember[]> => {
  if (isPdf(file)) return parsePdf(file);
  throw new Error('Formato file non supportato. Usa un PDF.');
};

export type { ParsedCrewMember } from './crewTableParser';

