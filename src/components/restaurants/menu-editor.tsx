"use client";
/* eslint-disable @next/next/no-img-element */
import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Eye, EyeOff, GripVertical, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PriceInput } from "@/components/ui/price-input";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MENU_TAGS } from "@/lib/menu-tags";
import type { MenuLocale } from "@/i18n/routing";
import { LANGUAGE_NAMES, MENU_DICT } from "@/lib/menu-i18n";
import { formatTND, money, parseTND } from "@/lib/money";
import {
  deleteCategory, deleteItem, reorderCategories, reorderItems, saveCategory, saveItem, setCategoryActive, setItemAvailable, uploadItemPhoto,
} from "@/server/actions/menu";
import type { EditorCategory, EditorItem, Translations } from "@/server/menus";
import { useAction } from "@/components/ui/use-action";
import { AutoBadge, ItemTranslateButton } from "./menu-translate";
import { AllergensField, OptionGroupsEditor, SuggestionsField, toEditableGroups, toGroupsPayload, type EditableGroup } from "./item-extras-editor";

type Props = {
  restaurantId: string;
  categories: EditorCategory[];
  languages: MenuLocale[];
  defaultLanguage: MenuLocale;
  photos: boolean;
  timePrices: boolean;
  canEdit: boolean;
  photoUrls: Record<string, string>;
  /** AI translation available (API key configured): shows the item dialog "Translate" button. */
  aiTranslate?: boolean;
};

const nameOf = (t: Translations, lang: string) => t[lang]?.name || Object.values(t)[0]?.name || "—";

function useDnd() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
}

function Sortable({ id, disabled, children }: { id: string; disabled: boolean; children: (handle: React.ReactNode) => React.ReactNode }) {
  const t = useTranslations("menuEditor");
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  const handle = disabled ? null : (
    <button type="button" className="cursor-grab touch-none rounded p-1 text-muted-foreground hover:bg-muted" aria-label={t("drag")} {...attributes} {...listeners}>
      <GripVertical className="size-4" />
    </button>
  );
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={isDragging ? "relative z-10 opacity-80" : undefined}>
      {children(handle)}
    </div>
  );
}

export function MenuEditor(props: Props) {
  const t = useTranslations("menuEditor");
  const { pending, run } = useAction();
  const { ask, confirmDialog } = useConfirm();
  const sensors = useDnd();
  // Local copy for optimistic reordering; reset whenever the server sends new data.
  const [source, setSource] = useState(props.categories);
  const [cats, setCats] = useState(props.categories);
  if (source !== props.categories) {
    setSource(props.categories);
    setCats(props.categories);
  }
  const [catDialog, setCatDialog] = useState<EditorCategory | "new" | null>(null);
  const [itemDialog, setItemDialog] = useState<{ item: EditorItem | null; categoryId: string } | null>(null);
  const lang = props.defaultLanguage;

  const onCatDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = cats.findIndex((c) => c.id === e.active.id), to = cats.findIndex((c) => c.id === e.over!.id);
    const next = arrayMove(cats, from, to);
    setCats(next);
    run(() => reorderCategories(props.restaurantId, next.map((c) => c.id)), { silent: true });
  };
  const onItemDragEnd = (categoryId: string) => (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const cat = cats.find((c) => c.id === categoryId)!;
    const from = cat.items.findIndex((i) => i.id === e.active.id), to = cat.items.findIndex((i) => i.id === e.over!.id);
    const items = arrayMove(cat.items, from, to);
    setCats(cats.map((c) => (c.id === categoryId ? { ...c, items } : c)));
    run(() => reorderItems(props.restaurantId, categoryId, items.map((i) => i.id)), { silent: true });
  };

  return (
    <div className="space-y-4">
      {cats.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">{t("emptyMenu")}</p> : null}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onCatDragEnd}>
        <SortableContext items={cats.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          {cats.map((c) => (
            <Sortable key={c.id} id={c.id} disabled={!props.canEdit || pending}>
              {(handle) => (
                <section className={`rounded-xl border bg-card ${c.active ? "" : "opacity-60"}`}>
                  <header className="flex items-center gap-2 border-b p-3">
                    {handle}
                    <h3 className="min-w-0 flex-1 truncate font-semibold">{nameOf(c.t, lang)}<AutoBadge t={c.t} /></h3>
                    <span className="text-xs text-muted-foreground">{t("itemsCount", { count: c.items.length })}</span>
                    {props.canEdit ? (
                      <>
                        <Button size="icon" variant="ghost" aria-label={c.active ? t("hide") : t("show")} disabled={pending} onClick={() => run(() => setCategoryActive(props.restaurantId, c.id, !c.active))}>
                          {c.active ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                        </Button>
                        <Button size="icon" variant="ghost" aria-label={t("editCategory")} onClick={() => setCatDialog(c)}>
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t("deleteCategory")}
                          disabled={pending}
                          onClick={async () => { if (await ask({ message: t("confirmDeleteCategory"), destructive: true })) run(() => deleteCategory(props.restaurantId, c.id)); }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </>
                    ) : null}
                  </header>
                  <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onItemDragEnd(c.id)}>
                    <SortableContext items={c.items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                      <div className="divide-y">
                        {c.items.map((it) => (
                          <Sortable key={it.id} id={it.id} disabled={!props.canEdit || pending}>
                            {(h) => (
                              <div className={`flex items-center gap-2 p-3 ${it.available ? "" : "bg-muted/50"}`}>
                                {h}
                                {props.photos ? (
                                  it.photoUploadId && props.photoUrls[it.photoUploadId] ? (
                                    <img src={props.photoUrls[it.photoUploadId]} alt="" className="size-10 shrink-0 rounded object-cover" />
                                  ) : (
                                    <span className="flex size-10 shrink-0 items-center justify-center rounded border border-dashed text-muted-foreground" title={t("noPhoto")}>
                                      <ImagePlus className="size-4" aria-hidden />
                                    </span>
                                  )
                                ) : null}
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-sm font-medium">{nameOf(it.t, lang)}<AutoBadge t={it.t} /></div>
                                  <div className="text-xs text-muted-foreground tabular-nums">
                                    {it.priceMillimes != null ? money(it.priceMillimes) : "—"}
                                    {it.optionGroups.length ? ` · ${t("options.count", { count: it.optionGroups.length })}` : ""}
                                    {props.languages.some((l) => !it.t[l]?.name) ? ` · ${t("missingTranslations")}` : ""}
                                  </div>
                                </div>
                                {props.canEdit ? (
                                  <>
                                    <label className="flex items-center gap-1.5 text-xs">
                                      <input
                                        type="checkbox"
                                        checked={it.available}
                                        disabled={pending}
                                        onChange={(e) => {
                                          const available = e.target.checked;
                                          // optimistic: reflect the toggle immediately
                                          setCats((cur) => cur.map((cc) => ({ ...cc, items: cc.items.map((x) => (x.id === it.id ? { ...x, available } : x)) })));
                                          run(() => setItemAvailable(props.restaurantId, it.id, available), { silent: true });
                                        }}
                                      />
                                      {t("available")}
                                    </label>
                                    <Button size="icon" variant="ghost" aria-label={t("editItem")} onClick={() => setItemDialog({ item: it, categoryId: c.id })}>
                                      <Pencil className="size-4" />
                                    </Button>
                                  </>
                                ) : !it.available ? (
                                  <span className="text-xs text-muted-foreground">{t("unavailable")}</span>
                                ) : null}
                              </div>
                            )}
                          </Sortable>
                        ))}
                      </div>
                    </SortableContext>
                  </DndContext>
                  {props.canEdit ? (
                    <div className="p-2">
                      <Button size="sm" variant="ghost" onClick={() => setItemDialog({ item: null, categoryId: c.id })}>
                        <Plus className="size-4" /> {t("addItem")}
                      </Button>
                    </div>
                  ) : null}
                </section>
              )}
            </Sortable>
          ))}
        </SortableContext>
      </DndContext>
      {props.canEdit ? (
        <Button variant="outline" onClick={() => setCatDialog("new")}>
          <Plus className="size-4" /> {t("addCategory")}
        </Button>
      ) : null}

      {catDialog ? (
        <CategoryDialog
          key={catDialog === "new" ? "new" : catDialog.id}
          {...props}
          category={catDialog === "new" ? null : catDialog}
          onClose={() => setCatDialog(null)}
        />
      ) : null}
      {itemDialog ? (
        <ItemDialog
          key={itemDialog.item?.id ?? `new-${itemDialog.categoryId}`}
          {...props}
          categories={cats}
          item={itemDialog.item}
          categoryId={itemDialog.categoryId}
          onClose={() => setItemDialog(null)}
        />
      ) : null}
      {confirmDialog}
    </div>
  );
}

/* --------------------------- translation fields --------------------------- */

function TranslationFields({ languages, defaultLanguage, value, onChange, withDescription }: {
  languages: MenuLocale[]; defaultLanguage: MenuLocale; value: Translations; onChange: (v: Translations) => void; withDescription: boolean;
}) {
  const t = useTranslations("menuEditor");
  const [tab, setTab] = useState<MenuLocale>(defaultLanguage);
  const ordered = [defaultLanguage, ...languages.filter((l) => l !== defaultLanguage)];
  const cur = value[tab] ?? { name: "", description: null };
  const set = (patch: Partial<{ name: string; description: string | null }>) => onChange({ ...value, [tab]: { ...cur, ...patch } });
  return (
    <div className="space-y-3">
      <div role="tablist" className="flex flex-wrap gap-1">
        {ordered.map((l) => (
          <button
            key={l}
            type="button"
            role="tab"
            aria-selected={tab === l}
            onClick={() => setTab(l)}
            className={`rounded-md border px-2.5 py-1 text-xs ${tab === l ? "bg-primary text-primary-foreground" : ""} ${value[l]?.name ? "" : "border-dashed"}`}
          >
            {LANGUAGE_NAMES[l]}{l === defaultLanguage ? " *" : ""}
          </button>
        ))}
      </div>
      <div className="space-y-1.5" dir={tab === "ar" ? "rtl" : "ltr"}>
        <Label htmlFor={`name-${tab}`}>{t("name")} ({LANGUAGE_NAMES[tab]})</Label>
        <Input id={`name-${tab}`} value={cur.name} maxLength={120} required={tab === defaultLanguage} onChange={(e) => set({ name: e.target.value })} />
      </div>
      {withDescription ? (
        <div className="space-y-1.5" dir={tab === "ar" ? "rtl" : "ltr"}>
          <Label htmlFor={`desc-${tab}`}>{t("description")}</Label>
          <Textarea id={`desc-${tab}`} rows={2} maxLength={500} value={cur.description ?? ""} onChange={(e) => set({ description: e.target.value })} />
        </div>
      ) : null}
      {tab !== defaultLanguage && value[defaultLanguage]?.name ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => set({ name: value[defaultLanguage]!.name, description: value[defaultLanguage]!.description ?? null })}>
          {t("copyFromDefault")}
        </Button>
      ) : null}
    </div>
  );
}

const toPayload = (v: Translations) =>
  Object.fromEntries(Object.entries(v).map(([l, x]) => [l, { name: x.name.trim(), description: (x.description ?? "").trim() }]));

function CategoryDialog({ restaurantId, languages, defaultLanguage, category, onClose }: Props & { category: EditorCategory | null; onClose: () => void }) {
  const t = useTranslations("menuEditor");
  const tc = useTranslations("common");
  const { pending, run } = useAction();
  const [value, setValue] = useState<Translations>(category?.t ?? {});
  const [suggestDefault, setSuggestDefault] = useState(category?.suggestDefault ?? false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{category ? t("editCategory") : t("addCategory")}</DialogTitle></DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveCategory({ restaurantId, id: category?.id, t: toPayload(value), suggestDefault }), { onOk: onClose });
          }}
          className="space-y-4"
        >
          <TranslationFields languages={languages} defaultLanguage={defaultLanguage} value={value} onChange={setValue} withDescription />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={suggestDefault} onChange={(e) => setSuggestDefault(e.target.checked)} />
            <span>
              {t("suggestions.categoryDefault")}
              <span className="block text-xs text-muted-foreground">{t("suggestions.categoryDefaultHint")}</span>
            </span>
          </label>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
            <Button type="submit" disabled={pending}>{tc("save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}


const fmt = (m: number | null) => (m == null ? "" : formatTND(m).replace(/\s?DT$/, ""));

function ItemDialog({ restaurantId, languages, defaultLanguage, categories, item, categoryId, photos, timePrices, photoUrls, aiTranslate, onClose }: Props & {
  item: EditorItem | null; categoryId: string; onClose: () => void;
}) {
  const t = useTranslations("menuEditor");
  const tc = useTranslations("common");
  const { pending, run } = useAction();
  const { ask, confirmDialog } = useConfirm();
  const [value, setValue] = useState<Translations>(item?.t ?? {});
  // Languages filled by the AI "Translate" button: saved as machine-translated while left unchanged.
  const [aiFilled, setAiFilled] = useState<Translations>({});
  const [cat, setCat] = useState(categoryId);
  const [price, setPrice] = useState(fmt(item?.priceMillimes ?? null));
  const [lunch, setLunch] = useState(fmt(item?.priceLunchMillimes ?? null));
  const [dinner, setDinner] = useState(fmt(item?.priceDinnerMillimes ?? null));
  const [tags, setTags] = useState<string[]>(item?.tags ?? []);
  const [available, setAvailable] = useState(item?.available ?? true);
  const [groups, setGroups] = useState<EditableGroup[]>(() => toEditableGroups(item?.optionGroups ?? []));
  const [allergens, setAllergens] = useState<string[]>(item?.allergens ?? []);
  const [suggested, setSuggested] = useState<string[]>(item?.suggestedItemIds ?? []);
  const [newPhoto, setNewPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const tagNames = MENU_DICT[defaultLanguage === "ar" ? "ar" : defaultLanguage].tags;

  const parse = (s: string): number | null | "bad" => {
    if (!s.trim()) return null;
    try {
      const v = parseTND(s);
      return v >= 0 ? v : "bad";
    } catch {
      return "bad";
    }
  };

  const addAnother = useRef(false);
  const priceError = (s: string) => (parse(s) === "bad" ? t("errors.price") : undefined);

  const resetForNext = () => {
    setValue({});
    setAiFilled({});
    setPrice("");
    setLunch("");
    setDinner("");
    setTags([]);
    setAvailable(true);
    setGroups([]);
    setAllergens([]);
    setSuggested([]);
    setNewPhoto(null);
    setPreview(null);
    toast.success(t("itemSaved"));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const again = addAnother.current;
    addAnother.current = false;
    const p = parse(price), l = parse(lunch), d = parse(dinner);
    if (p === "bad" || l === "bad" || d === "bad") return; // shown inline next to each price
    const autoLocales = Object.keys(aiFilled).filter(
      (k) => value[k]?.name === aiFilled[k].name && (value[k]?.description ?? "") === (aiFilled[k].description ?? ""),
    );
    const optionGroups = toGroupsPayload(groups);
    if (!optionGroups) return; // invalid supplement, shown inline
    run(
      () => saveItem({
        restaurantId,
        id: item?.id,
        data: { categoryId: cat, t: toPayload(value), priceMillimes: p, priceLunchMillimes: l, priceDinnerMillimes: d, tags, available, autoLocales },
        extras: { optionGroups, allergens, suggestedItemIds: suggested },
      }),
      {
        onOk: async (r) => {
          // A photo picked while creating an item is uploaded once the item exists.
          if (!item && newPhoto && r.id) {
            const fd = new FormData();
            fd.set("restaurantId", restaurantId);
            fd.set("itemId", r.id);
            fd.set("photo", newPhoto);
            const up = await uploadItemPhoto(fd);
            if (!up.ok) toast.error(t(up.error === "too_large" ? "errors.too_large" : up.error === "bad_type" ? "errors.bad_type" : "errors.generic"));
          }
          if (again) resetForNext();
          else onClose();
        },
      },
    );
  };

  const pickPhoto = (file: File | null) => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(file ? URL.createObjectURL(file) : null);
    if (!file) return setNewPhoto(null);
    if (!item) return setNewPhoto(file); // uploaded after the item is created
    const fd = new FormData();
    fd.set("restaurantId", restaurantId);
    fd.set("itemId", item.id);
    fd.set("photo", file);
    run(() => uploadItemPhoto(fd));
  };
  const removePhoto = () => {
    if (!item) return pickPhoto(null);
    const fd = new FormData();
    fd.set("restaurantId", restaurantId);
    fd.set("itemId", item.id);
    fd.set("remove", "on");
    setPreview(null);
    run(() => uploadItemPhoto(fd));
  };
  const shownPhoto = preview ?? (item?.photoUploadId ? photoUrls[item.photoUploadId] : null);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{item ? t("editItem") : t("addItem")}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <TranslationFields languages={languages} defaultLanguage={defaultLanguage} value={value} onChange={setValue} withDescription />
          {aiTranslate && languages.length > 1 ? (
            <ItemTranslateButton
              restaurantId={restaurantId}
              defaultLanguage={defaultLanguage}
              value={value}
              categoryName={nameOf(categories.find((c) => c.id === cat)?.t ?? {}, defaultLanguage)}
              onFill={(next, filled) => {
                setValue(next);
                setAiFilled((cur) => ({ ...cur, ...Object.fromEntries(filled.map((l) => [l, next[l]])) }));
              }}
            />
          ) : null}
          {photos ? (
            <div className="flex items-center gap-3 rounded-lg border border-dashed p-3">
              {shownPhoto ? (
                <img src={shownPhoto} alt="" className="size-20 shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="flex size-20 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><ImagePlus className="size-6" aria-hidden /></span>
              )}
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="item-photo">{t("photo")}</Label>
                <Input id="item-photo" type="file" accept="image/png,image/jpeg,image/webp" disabled={pending} onChange={(e) => { pickPhoto(e.target.files?.[0] ?? null); e.target.value = ""; }} className="max-w-64" />
                {shownPhoto ? <button type="button" onClick={removePhoto} className="text-xs text-destructive underline-offset-2 hover:underline">{t("removePhoto")}</button> : <p className="text-xs text-muted-foreground">{t("photoHint")}</p>}
              </div>
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-3">
            <PriceInput id="price" label={t("price")} value={price} onChange={setPrice} error={priceError(price)} />
            {timePrices ? (
              <>
                <PriceInput id="lunch" label={t("priceLunch")} value={lunch} onChange={setLunch} error={priceError(lunch)} />
                <PriceInput id="dinner" label={t("priceDinner")} value={dinner} onChange={setDinner} error={priceError(dinner)} />
              </>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cat">{t("category")}</Label>
            <select id="cat" value={cat} onChange={(e) => setCat(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{nameOf(c.t, defaultLanguage)}</option>
              ))}
            </select>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">{t("tags")}</legend>
            <div className="flex flex-wrap gap-2">
              {MENU_TAGS.map((tag) => (
                <label key={tag} className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs">
                  <input type="checkbox" checked={tags.includes(tag)} onChange={(e) => setTags((cur) => (e.target.checked ? [...cur, tag] : cur.filter((x) => x !== tag)))} />
                  {tagNames[tag]}
                </label>
              ))}
            </div>
          </fieldset>
          <AllergensField value={allergens} onChange={setAllergens} language={defaultLanguage} />
          <OptionGroupsEditor value={groups} onChange={setGroups} languages={languages} defaultLanguage={defaultLanguage} />
          <SuggestionsField
            value={suggested}
            onChange={setSuggested}
            candidates={categories.flatMap((c) => c.items.filter((i) => i.id !== item?.id).map((i) => ({ id: i.id, name: nameOf(i.t, defaultLanguage), category: nameOf(c.t, defaultLanguage) })))}
          />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} /> {t("available")}
          </label>
          <DialogFooter className="gap-2 sm:justify-between">
            {item ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive"
                  disabled={pending}
                  onClick={async () => { if (await ask({ message: t("confirmDeleteItem"), destructive: true })) run(() => deleteItem(restaurantId, item.id), { onOk: onClose }); }}
                >
                  <Trash2 className="size-4" /> {tc("delete")}
                </Button>
                {confirmDialog}
              </>
            ) : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>{tc("cancel")}</Button>
              {!item ? (
                <Button type="submit" variant="outline" disabled={pending} onClick={() => { addAnother.current = true; }}>{t("saveAndAdd")}</Button>
              ) : null}
              <Button type="submit" disabled={pending}>{tc("save")}</Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
