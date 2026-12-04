import { useId, useRef, useState } from "react";
import { Combobox } from "@base-ui/react/combobox";
import { motion, useReducedMotion } from "motion/react";

const regionLabel = (option) => option.label;
const regionValue = (option) => option.value;

export default function RegionCombobox({ regions, query, selected, onQueryChange, onSelect }) {
  const id = useId();
  const inputRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(null);
  const reduceMotion = useReducedMotion();
  const search = query.trim().toLowerCase();
  const suggestions = !search || selected
    ? regions.slice(0, 6)
    : regions.filter((region) => region.searchTerms.some((term) => term.toLowerCase().includes(search)));

  return (
    <Combobox.Root
      items={suggestions}
      filter={null}
      value={selected}
      inputValue={query}
      open={open && suggestions.length > 0}
      onOpenChange={setOpen}
      itemToStringLabel={regionLabel}
      itemToStringValue={regionValue}
      onInputValueChange={(value, details) => {
        if (details.reason === "input-change") {
          onQueryChange(value);
          setOpen(true);
        }
      }}
      onValueChange={onSelect}
      onItemHighlighted={(option) => setHighlight(option?.value ?? null)}
    >
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-stone-700">지역</label>
      <Combobox.InputGroup className="region-input-group">
        <Combobox.Input ref={inputRef} id={id} placeholder="예: 성수, 한남, 연남" className="region-input" />
        {query && (
          <button
            type="button"
            aria-label="지역 지우기"
            className="region-input-action"
            onClick={() => {
              onSelect(null);
              inputRef.current?.focus();
              setOpen(true);
            }}
          >×</button>
        )}
        <Combobox.Trigger aria-label="지역 목록 열기" className="region-input-action region-trigger">
          <span aria-hidden="true" />
        </Combobox.Trigger>
      </Combobox.InputGroup>
      {search && !suggestions.length && (
        <p className="region-empty" role="status">일치하는 지역이 없어요.</p>
      )}
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={6} align="start" className="region-positioner">
          <Combobox.Popup className="region-popup">
            {suggestions.length > 0 && (
              <p className="region-menu-label">{!search || selected ? "추천 지역" : "일치하는 지역"}</p>
            )}
            <Combobox.List className="region-list">
              {(option) => (
                <Combobox.Item key={option.value} value={option} className="region-option">
                  {highlight === option.value && (
                    <motion.span
                      aria-hidden="true"
                      className="region-highlight"
                      layoutId={reduceMotion ? undefined : id}
                      transition={{ type: "spring", duration: 0.23, bounce: 0 }}
                    />
                  )}
                  <span className="region-option-label">
                    <span>{option.label}</span>
                    {option.district && <small>{option.district}</small>}
                  </span>
                  <Combobox.ItemIndicator className="region-option-check">✓</Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
