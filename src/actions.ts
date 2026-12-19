/** 视图之间跳转的小桥：具体实现由 main.ts 填上，避免模块循环依赖。 */
export const actions: {
  /** 打开板块：today / plan / all / flag / urgent / done / folder:<id> */
  open: (id: string) => void;
  /** 回到首页。 */
  home: () => void;
} = {
  open: () => {},
  home: () => {},
};
