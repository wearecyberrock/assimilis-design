/**
 * Assimilis Design: standalone ProjectSearchModal UI removed (keeps pure catalog helper for callers).
 */
import type { WorkspaceCollabContext } from '@open-design/contracts';
import type { Project } from '../types';

interface Props {
  projects: Project[];
  workspaceContext?: WorkspaceCollabContext | null;
  onOpenProject: (id: string) => Promise<boolean> | Promise<void> | boolean | void;
  onClose: () => void;
}

export function buildProjectSearchCatalog(
  draftProjects: readonly Project[],
  sharedProjects: readonly Project[],
): Project[] {
  const projectsById = new Map<string, Project>();
  for (const project of draftProjects) projectsById.set(project.id, project);
  for (const project of sharedProjects) projectsById.set(project.id, project);
  return [...projectsById.values()];
}

export function ProjectSearchModal(_props: Props) {
  return null;
}
