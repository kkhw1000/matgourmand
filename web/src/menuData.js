export const menuCategories = ["메인", "사이드", "음료", "기타"];

export function menuStatus(item) {
  return {
    category: menuCategories.includes(item.category) ? item.category : "기타",
    soldOut: item.soldOut === true,
    visible: item.visible !== false
  };
}

export function publicMenu(items = []) {
  return items.filter(item => item.visible !== false).map(item => ({ ...item, ...menuStatus(item) }));
}
