export const CATCH_MAP_PAGE_SIZE = 4;

export type CatchMapCarouselScope = {
  game: string;
  location: string;
  area?: number;
  method: string;
  pokemon?: number;
};

export type CatchMapCarouselState = {
  contextKey: string;
  page: number;
};

export function catchMapCarouselContextKey(scope: CatchMapCarouselScope) {
  return JSON.stringify([scope.game, scope.location, scope.area ?? null, scope.method, scope.pokemon ?? null]);
}

export function resetCatchMapCarousel(scope: CatchMapCarouselScope): CatchMapCarouselState {
  return { contextKey: catchMapCarouselContextKey(scope), page: 0 };
}

export function catchMapCarouselPageCount(itemCount: number) {
  return Math.ceil(Math.max(0, Math.floor(itemCount)) / CATCH_MAP_PAGE_SIZE);
}

export function catchMapCarouselPage(state: CatchMapCarouselState, contextKey: string, itemCount: number) {
  if (state.contextKey !== contextKey) return 0;
  const pageCount = catchMapCarouselPageCount(itemCount);
  return pageCount === 0 ? 0 : Math.max(0, Math.min(Math.floor(state.page), pageCount - 1));
}

export function catchMapCarouselPageItems<T>(items: readonly T[], page: number) {
  const safePage = catchMapCarouselPage({ contextKey: "items", page }, "items", items.length);
  const start = safePage * CATCH_MAP_PAGE_SIZE;
  return items.slice(start, start + CATCH_MAP_PAGE_SIZE);
}

export function catchMapCarouselRange(page: number, itemCount: number) {
  const pageCount = catchMapCarouselPageCount(itemCount);
  if (pageCount === 0) return null;
  const safePage = Math.max(0, Math.min(Math.floor(page), pageCount - 1));
  return {
    start: safePage * CATCH_MAP_PAGE_SIZE + 1,
    end: Math.min((safePage + 1) * CATCH_MAP_PAGE_SIZE, itemCount),
  };
}

export function stepCatchMapCarousel(state: CatchMapCarouselState, contextKey: string, itemCount: number, direction: -1 | 1): CatchMapCarouselState {
  const pageCount = catchMapCarouselPageCount(itemCount);
  const page = catchMapCarouselPage(state, contextKey, itemCount);
  return {
    contextKey,
    page: pageCount === 0 ? 0 : Math.max(0, Math.min(page + direction, pageCount - 1)),
  };
}
