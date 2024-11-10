import React from 'react';
import { X, Github, Globe } from 'lucide-react';

type AboutProps = {
  onClose: () => void;
};

export const About: React.FC<AboutProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-[#12122A] rounded-xl shadow-xl w-[500px]">
        <div className="p-4 border-b border-indigo-900/30 flex items-center justify-between">
          <h2 className="text-xl font-semibold text-indigo-200">About Loonarr Studio</h2>
          <button 
            onClick={onClose}
            className="p-2 hover:bg-indigo-600/20 rounded-lg transition-colors"
          >
            <X className="h-5 w-5 text-indigo-400" />
          </button>
        </div>
        
        <div className="p-6">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold text-indigo-200 mb-2">Loonarr Studio</h1>
            <p className="text-indigo-400">Version 0.0.1</p>
          </div>

          <div className="space-y-4 text-indigo-300">
            <p>
              A modern streaming and recording studio for content creators.
            </p>
            <p>
              Built with React, TypeScript, and Electron.
            </p>
          </div>

          <div className="mt-8 flex justify-center gap-4">
            <a 
              href="https://github.com/yourusername/loonarr-studio"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600/20 text-indigo-400 rounded-lg hover:bg-indigo-600/30"
            >
              <Github className="h-5 w-5" />
              GitHub
            </a>
            <a 
              href="https://loonarr.studio"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600/20 text-indigo-400 rounded-lg hover:bg-indigo-600/30"
            >
              <Globe className="h-5 w-5" />
              Website
            </a>
          </div>

          <div className="mt-8 pt-4 border-t border-indigo-900/30 text-center text-indigo-400 text-sm">
            © 2024 Loonarr Studio. All rights reserved.
          </div>
        </div>
      </div>
    </div>
  );
}; 