import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DESIGN_SYSTEMS_DIR = path.join(ROOT, 'design-systems');
export const SKILLS_DIR = path.join(ROOT, 'skills');
export const TEMPLATES_DIR = path.join(ROOT, 'design-templates');
// Same override the daemon honours, so files the MCP writes land where the daemon serves them.
export const DATA_DIR = process.env.OD_DATA_DIR ? path.resolve(process.env.OD_DATA_DIR) : path.join(ROOT, '.od');
export const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
