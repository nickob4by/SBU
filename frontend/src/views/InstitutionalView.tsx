import React from 'react';
import { BlankState } from '../components/BlankState';
import { InstitutionalPdfView } from '../components/institutional/InstitutionalPdfView';
import { SubTab } from '../components/Sidebar';
import { PersonnelAccount } from '../types/auth';
import { SUBTAB_TO_PDF_CATEGORY } from '../types/institutionalPdf';

interface InstitutionalViewProps {
  currentSubTab: SubTab;
  currentUser?: PersonnelAccount | null;
}

export const InstitutionalView: React.FC<InstitutionalViewProps> = ({
  currentSubTab,
  currentUser,
}) => {
  const pdfCategory = SUBTAB_TO_PDF_CATEGORY[currentSubTab];

  return (
    <BlankState>
      {pdfCategory && (
        <InstitutionalPdfView
          key={pdfCategory}
          category={pdfCategory}
          currentUser={currentUser}
        />
      )}
    </BlankState>
  );
};
