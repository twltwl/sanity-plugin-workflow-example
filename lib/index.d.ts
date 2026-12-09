import { CurrentUser } from "sanity";
type State = {
  id: string;
  transitions: string[];
  title: string;
  roles?: string[];
  requireAssignment?: boolean;
  requireValidation?: boolean;
  color?: 'primary' | 'success' | 'warning' | 'danger';
};
type FilterOptions = {
  locales: string[];
};
type WorkflowConfig = {
  schemaTypes: string[];
  states?: State[];
  filters?: (user: CurrentUser | null) => FilterOptions | undefined;
};
export declare const workflow: import("sanity").Plugin<WorkflowConfig>;
export {};