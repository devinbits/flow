export interface TemplateExpression {
  raw: string;
  expression: string;
  start: number;
  end: number;
}

const TEMPLATE_REGEX = /\{\{\s*(.+?)\s*\}\}/g;

export function parseTemplateString(input: string): TemplateExpression[] {
  const expressions: TemplateExpression[] = [];
  let match: RegExpExecArray | null;

  TEMPLATE_REGEX.lastIndex = 0;
  while ((match = TEMPLATE_REGEX.exec(input)) !== null) {
    expressions.push({
      raw: match[0],
      expression: match[1].trim(),
      start: match.index,
      end: match.index + match[0].length,
    });
  }

  return expressions;
}

export function isTemplateString(value: string): boolean {
  TEMPLATE_REGEX.lastIndex = 0;
  return TEMPLATE_REGEX.test(value);
}
