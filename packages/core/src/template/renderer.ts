import { MockLabError } from '@devinbits/mock-lab-types';
import { parseTemplateString, isTemplateString } from './parser';
import { evaluateExpression, type TemplateContext } from './evaluator';
import { MAX_TEMPLATE_DEPTH, MAX_TEMPLATE_EXPANSIONS } from './safety';

export function renderTemplate(value: unknown, context: TemplateContext): unknown {
  const counter = { count: 0 };
  return renderRecursive(value, context, 0, counter);
}

function renderRecursive(
  value: unknown,
  context: TemplateContext,
  depth: number,
  counter: { count: number },
): unknown {
  if (depth > MAX_TEMPLATE_DEPTH) {
    throw new MockLabError(
      'TEMPLATE_ERROR',
      `Max template recursion depth (${MAX_TEMPLATE_DEPTH}) exceeded`,
    );
  }

  if (typeof value === 'string') {
    return renderString(value, context, counter);
  }

  if (Array.isArray(value)) {
    return value.map((item) => renderRecursive(item, context, depth + 1, counter));
  }

  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      result[key] = renderRecursive(val, context, depth + 1, counter);
    }
    return result;
  }

  return value;
}

function renderString(
  value: string,
  context: TemplateContext,
  counter: { count: number },
): unknown {
  if (!isTemplateString(value)) {
    return value;
  }

  const expressions = parseTemplateString(value);

  if (expressions.length === 1 && expressions[0].raw === value) {
    if (counter.count >= MAX_TEMPLATE_EXPANSIONS) {
      throw new MockLabError(
        'TEMPLATE_ERROR',
        `Max template expansions (${MAX_TEMPLATE_EXPANSIONS}) exceeded`,
      );
    }
    counter.count++;
    return evaluateExpression(expressions[0].expression, context);
  }

  let result = value;
  for (const expr of expressions) {
    if (counter.count >= MAX_TEMPLATE_EXPANSIONS) {
      throw new MockLabError(
        'TEMPLATE_ERROR',
        `Max template expansions (${MAX_TEMPLATE_EXPANSIONS}) exceeded`,
      );
    }
    counter.count++;
    const resolved = evaluateExpression(expr.expression, context);
    result = result.replace(expr.raw, String(resolved ?? ''));
  }

  return result;
}
