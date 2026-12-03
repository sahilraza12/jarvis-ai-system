import path from 'path';

// 1. Allowed Applications Whitelist
export const ALLOWED_APPS = {
  chrome: 'start chrome',
  vscode: 'code',
  code: 'code',
  notepad: 'start notepad',
  calculator: 'start calc',
  calc: 'start calc',
  cmd: 'start cmd',
  terminal: 'start cmd'
};

// 2. Validate Application Name
export function validateApp(appName) {
  const cleanName = appName.toLowerCase().trim();
  if (ALLOWED_APPS[cleanName]) {
    return ALLOWED_APPS[cleanName];
  }
  return null;
}