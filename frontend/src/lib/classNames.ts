/** Joins the class names that apply: `classNames('row', isOpen && 'open')`. */
const classNames = (...names: (string | false | null | undefined)[]): string => names.filter(Boolean).join(' ');

export default classNames;
