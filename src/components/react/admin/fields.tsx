import { useState } from "react";

export const labelClass = "text-sm font-bold";

export function TagPicker({
  known,
  selected,
  onChange,
}: Readonly<{
  known: readonly string[];
  selected: readonly string[];
  onChange: (tags: readonly string[]) => void;
}>) {
  const [added, setAdded] = useState("");
  // the order never changes when a tag is picked: known tags as listed, then new ones as added
  const [extras, setExtras] = useState<readonly string[]>([]);
  const all = [...new Set([...known, ...extras, ...selected])];
  const toggle = (tag: string) => {
    onChange(
      selected.includes(tag)
        ? selected.filter((t) => t !== tag)
        : [...selected, tag],
    );
  };
  const add = () => {
    const tag = added.trim();
    if (tag !== "" && !selected.includes(tag)) {
      onChange([...selected, tag]);
      setExtras((current) => [...current, tag]);
    }
    setAdded("");
  };

  return (
    <fieldset className="grid gap-2">
      <legend className={labelClass}>タグ（いくつでも選べます）</legend>
      <div className="flex flex-wrap items-center gap-2">
        {all.map((tag) => (
          <button
            key={tag}
            type="button"
            aria-pressed={selected.includes(tag)}
            className={`btn btn-sm ${selected.includes(tag) ? "btn-primary" : "btn-soft"}`}
            onClick={() => {
              toggle(tag);
            }}
          >
            {tag}
          </button>
        ))}
        <input
          aria-label="新しいタグ"
          className="input input-sm input-bordered w-36"
          placeholder="新しいタグ"
          value={added}
          onChange={(event) => {
            setAdded(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn btn-sm" onClick={add}>
          追加
        </button>
      </div>
    </fieldset>
  );
}

export function Visibility({
  draft,
  onChange,
}: Readonly<{ draft: boolean; onChange: (draft: boolean) => void }>) {
  return (
    <fieldset className="grid gap-1">
      <legend className={labelClass}>公開の状態</legend>
      <div className="flex flex-wrap items-center gap-3">
        <div className="join">
          <button
            type="button"
            aria-pressed={!draft}
            className={`btn join-item ${draft ? "" : "btn-primary"}`}
            onClick={() => {
              onChange(false);
            }}
          >
            公開する
          </button>
          <button
            type="button"
            aria-pressed={draft}
            className={`btn join-item ${draft ? "btn-warning" : ""}`}
            onClick={() => {
              onChange(true);
            }}
          >
            非公開
          </button>
        </div>
        <p className="text-base-content/80 text-sm">
          {draft
            ? "サイトに出ません。あとで「公開する」にして保存すると、公開されます。"
            : "保存すると、すぐにサイトに出ます。"}
        </p>
      </div>
    </fieldset>
  );
}
