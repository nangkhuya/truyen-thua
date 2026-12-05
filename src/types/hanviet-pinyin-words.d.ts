declare module 'hanviet-pinyin-words' {
  export type HanvietCharMap = Record<string, string[]>;
  export const hanvietData: Record<string, HanvietCharMap>;
  export function getHanviet(
    tradHanzi: string,
    pinyinWords: string[],
    firstCharUpperCase?: boolean,
  ): string;
  export function getAllHanvietsOfChar(tradHanzi: string): string[];
}

declare module 'opencc-js/from/cn' {
  const dictGroups: unknown[];
  export default dictGroups;
}

declare module 'opencc-js/to/cn' {
  const dictGroups: unknown[];
  export default dictGroups;
}
