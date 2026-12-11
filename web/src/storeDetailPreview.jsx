import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import FadeContent from "./FadeContent";
import "./storeDetailPreview.css";

const photo = (id, width) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}&q=85`;
const photos = [
  { src: photo("1546833999-b9f581a1996d", 1200), alt: "구운 소고기 요리" },
  { src: photo("1517248135467-4c7edcad34c4", 750), alt: "조명이 따뜻한 레스토랑 실내" },
  { src: photo("1558030006-450675393462", 750), alt: "그릴에 구운 스테이크" },
];
const tabs = ["홈", "메뉴", "리뷰", "매장정보"];
const menu = [
  { name: "숯불 한우 채끝", note: "숯불 향을 입힌 한우 채끝 150g", price: "49,000원", image: photos[0] },
  { name: "한우 등심 구이", note: "고소한 풍미의 한우 등심 150g", price: "45,000원", image: photos[2] },
  { name: "한우 된장 솥밥", note: "한우와 버섯을 넣고 지은 따뜻한 솥밥", price: "14,000원" },
];
const reviews = [
  { name: "미식산책", rating: "5.0", content: "채끝의 숯불 향이 좋았어요. 자리 간격이 넉넉해서 천천히 이야기하며 식사하기 편했습니다." },
  { name: "오늘한끼", rating: "4.5", content: "고기와 된장 솥밥 조합이 좋았어요. 대화하기 편한 분위기라 저녁 모임에 다시 오고 싶어요." },
];

function Menu({ limit }) {
  return <div className="menu-list">{menu.slice(0, limit).map((item) =>
    <div className="menu-row" key={item.name}>
      <div><h3>{item.name}</h3><p>{item.note}</p><strong>{item.price}</strong></div>
      {item.image && <img src={item.image.src} alt={item.image.alt} />}
    </div>
  )}</div>;
}

function StorePreview() {
  const [tab, setTab] = useState(0);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [bookingTime, setBookingTime] = useState("");
  const gallery = useRef(null);
  const booking = useRef(null);
  const buttons = useRef([]);

  function moveTab(event, index) {
    const next = { ArrowLeft: (index + 3) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setTab(next);
    buttons.current[next]?.focus();
  }

  function openGallery(index) {
    setGalleryIndex(index);
    gallery.current.showModal();
  }

  return <>
    <header className="masthead"><div className="wrap masthead-inner"><span className="wordmark">Mat<span>Gourmand</span></span><span className="preview-label">매장 상세 시안</span></div></header>
    <main className="wrap">
      <p className="breadcrumb">식당 탐색 <span aria-hidden="true">›</span> 서울 · 역삼 <span aria-hidden="true">›</span> 온화 모닥</p>
      <div className="gallery" aria-label="매장 사진">
        {photos.map((image, index) => <button className={`photo photo-${index}`} type="button" key={image.src} onClick={() => openGallery(index)} aria-label={`${image.alt} 크게 보기`}>
          <img src={image.src} alt={image.alt} />
          {index === 0 && <span className="gallery-label">사진 3장 ↗</span>}
        </button>)}
      </div>
      <div className="detail-grid">
        <div className="main-column">
          <section className="identity" aria-labelledby="store-name">
            <p className="category">역삼 <span>·</span> 한우 숯불구이</p>
            <h1 id="store-name">온화 모닥</h1>
            <p className="summary">은은한 숯불 향을 곁들인 한우 다이닝</p>
            <div className="facts">
              <button type="button" onClick={() => { setTab(2); buttons.current[2]?.focus(); }}><span className="star" aria-hidden="true">★</span> <strong>4.8</strong> 리뷰 2개</button>
              <span>역삼역 도보 5분</span><span>1인 4–7만원</span>
            </div>
          </section>
          <div className="tabs" role="tablist" aria-label="매장 상세 메뉴">
            {tabs.map((name, index) => <button key={name} ref={(element) => { buttons.current[index] = element; }}
              type="button" role="tab" id={`tab-${index}`} aria-selected={tab === index} aria-controls={`panel-${index}`} tabIndex={tab === index ? 0 : -1}
              onClick={() => setTab(index)} onKeyDown={(event) => moveTab(event, index)}>{name}</button>)}
          </div>
          {tabs.map((name, index) => <div key={name} role="tabpanel" id={`panel-${index}`} aria-labelledby={`tab-${index}`} tabIndex={tab === index ? 0 : -1} hidden={tab !== index}>
            {tab === index && <FadeContent key={index} trigger="mount" duration={0.24} initialOpacity={0.65}>
              <div className="panel-content">
                {index === 0 && <>
                  <section className="card"><h2>매장 소개</h2><p>숯불에 천천히 구운 한우와 제철 곁들임을 차려냅니다. 따뜻한 조명 아래 여유로운 저녁을 보내기 좋은 공간입니다.</p><div className="pills"><span>저녁 모임</span><span>테이블석</span><span>예약 가능</span></div></section>
                  <section className="card"><div className="section-heading"><h2>대표 메뉴</h2><button type="button" className="text-button" onClick={() => { setTab(1); buttons.current[1]?.focus(); }}>메뉴 전체보기 →</button></div><Menu limit={2} /></section>
                </>}
                {index === 1 && <section className="card"><h2>메뉴</h2><Menu limit={menu.length} /></section>}
                {index === 2 && <section className="card"><div className="section-heading"><h2>방문 리뷰</h2><strong className="review-score">★ 4.8 <small>리뷰 2개</small></strong></div>{reviews.map((review) => <article className="review" key={review.name}><h3>{review.name} <span>★ {review.rating}</span></h3><p>{review.content}</p></article>)}</section>}
                {index === 3 && <section className="card"><h2>매장정보</h2><dl className="store-info"><dt>주소</dt><dd>서울 강남구 역삼동 · 역삼역에서 도보 5분</dd><dt>영업시간</dt><dd>화–일 17:00–22:00 · 월요일 휴무</dd><dt>라스트오더</dt><dd>21:00</dd><dt>좌석</dt><dd>테이블석 · 최대 6인</dd><dt>주차</dt><dd>인근 유료 주차장 이용</dd></dl></section>}
              </div>
            </FadeContent>}
          </div>)}
        </div>
        <aside className="booking" aria-label="예약">
          <div><h2>예약 시간 확인</h2><p>원하는 방문 시간대를 살펴보세요.</p></div>
          <button type="button" className="primary" onClick={() => { setBookingTime(""); booking.current.showModal(); }}>예약하기 <span aria-hidden="true">→</span></button>
          <small>예약 동작을 확인할 수 있는 시안입니다.</small>
        </aside>
      </div>
    </main>
    <dialog ref={gallery} className="dialog gallery-dialog" aria-labelledby="gallery-title">
      <div className="dialog-heading"><h2 id="gallery-title">매장 사진</h2><form method="dialog"><button className="close" aria-label="사진 닫기">×</button></form></div>
      <img src={photos[galleryIndex].src} alt={photos[galleryIndex].alt} />
      <div className="photo-nav"><button type="button" onClick={() => setGalleryIndex((galleryIndex + 2) % 3)}>이전 사진</button><span aria-live="polite">{galleryIndex + 1} / 3</span><button type="button" onClick={() => setGalleryIndex((galleryIndex + 1) % 3)}>다음 사진</button></div>
    </dialog>
    <dialog ref={booking} className="dialog" aria-labelledby="booking-title">
      <div className="dialog-heading"><h2 id="booking-title">예약 시간 미리보기</h2><form method="dialog"><button className="close" aria-label="예약 닫기">×</button></form></div>
      <p>예시 시간대에서 원하는 시간을 선택해 보세요.</p>
      <div className="time-options">{["17:30", "18:30", "19:30"].map((time) => <button type="button" aria-pressed={bookingTime === time} key={time} onClick={() => setBookingTime(time)}>{time}</button>)}</div>
      <p className="time-status" role="status">{bookingTime ? `${bookingTime} 선택 · 시안에서는 예약이 접수되지 않습니다.` : "시간대를 선택해 주세요."}</p>
    </dialog>
  </>;
}

createRoot(document.getElementById("root")).render(<StorePreview />);
