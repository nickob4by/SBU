import React from 'react';

interface BlankStateProps {
  title?: string;
  subtitle?: string;
  blueprintRef?: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}

export const BlankState: React.FC<BlankStateProps> = ({ children }) => {
  return <div className="space-y-6">{children}</div>;
};
