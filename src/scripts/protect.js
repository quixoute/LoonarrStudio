const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Generate unique app key
const generateAppKey = () => {
  return crypto.randomBytes(32).toString('hex');
};

// Add code protection
const addProtection = () => {
  const appKey = generateAppKey();
  
  // Add environment variables
  const envContent = `
VITE_APP_KEY=${appKey}
VITE_APP_PROTECTED=true
`;
  fs.writeFileSync('.env', envContent);

  // Add runtime checks
  const runtimeCheck = `
if (!import.meta.env.VITE_APP_KEY || import.meta.env.VITE_APP_KEY !== '${appKey}') {
  throw new Error('Unauthorized application execution');
}
`;

  // Insert runtime check into entry file
  const entryFile = path.resolve(__dirname, '../main.ts');
  const content = fs.readFileSync(entryFile, 'utf8');
  fs.writeFileSync(entryFile, runtimeCheck + content);
};

addProtection(); 