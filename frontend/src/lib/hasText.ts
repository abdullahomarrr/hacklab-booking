/** Whether there is anything to read in it. Spaces and invisible characters do not count. */
const hasText = (text: string): boolean => /[\p{L}\p{N}\p{P}\p{S}]/u.test(text);

export default hasText;
