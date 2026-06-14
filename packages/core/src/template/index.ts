export { renderTemplate } from './renderer';
export { parseTemplateString, isTemplateString } from './parser';
export { evaluateExpression, resolvePath, type TemplateContext } from './evaluator';
export {
  BLOCKED_PATH_SEGMENTS,
  MAX_TEMPLATE_DEPTH,
  MAX_TEMPLATE_EXPANSIONS,
  assertSafePath,
} from './safety';
