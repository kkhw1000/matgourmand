import "./MenuThumbnail.css";

const icons = {
  메인: "M3 13h26c-1 6-5 11-13 11S4 19 3 13Zm9 14h8M11 9c2-2-2-3 0-5m5 5c2-2-2-3 0-5m5 5c2-2-2-3 0-5",
  사이드: "M3 21h26M5 18a11 11 0 0 1 22 0ZM16 7V4m-2 0h4M8 25h16",
  음료: "M8 10h16l-2 18H10L8 10Zm9 5 3-11 5-1M9 17c5-4 9 4 14 0",
  기타: "M5 15l20-9 2 9v10H5V15Zm0 0h22M5 20h22M12 11a3 3 0 1 1 5-2"
};

export default function MenuThumbnail({ item }) {
  return (
    <span className="menu-thumbnail" data-category={item.category} aria-hidden="true">
      {item.image ? <img draggable={false} src={item.image} alt="" /> : (
        <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d={icons[item.category] ?? icons.기타} />
        </svg>
      )}
      {item.soldOut && <span className="menu-ribbon">SOLD OUT</span>}
    </span>
  );
}
