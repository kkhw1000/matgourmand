const won = new Intl.NumberFormat("ko-KR");

export default function ReservationMenuSummary({ menuItems }) {
  if (!Array.isArray(menuItems) || !menuItems.length) return null;
  const total = menuItems.reduce((sum, item) => sum + item.price * item.quantity, 0);

  return (
    <div className="my-4 rounded-2xl border border-[#eee1d5] bg-[#fffbf7] p-4 text-sm text-stone-800">
      <h3 className="font-semibold">선택한 메뉴</h3>
      <ul className="mt-3 space-y-2">
        {menuItems.map(({ id, name, price, quantity }) => (
          <li key={id} className="flex flex-wrap justify-between gap-x-3 gap-y-1 [overflow-wrap:anywhere]">
            <span>{name} <span className="text-stone-600">× {quantity}개</span></span>
            <span className="ml-auto tabular-nums">{won.format(price * quantity)}원</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-[#eee1d5] pt-3 font-semibold">
        <span>메뉴 합계 <span className="text-xs font-normal text-stone-600">(예약금 별도)</span></span>
        <span className="ml-auto tabular-nums">{won.format(total)}원</span>
      </div>
    </div>
  );
}
