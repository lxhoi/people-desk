"use client";

import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  CircleUserRound,
  Filter,
  Plus,
  ListFilter,
  MapPin,
  EllipsisVertical,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { useClickOutside } from "@/components/ui/use-click-outside";
import { cn } from "@/lib/utils";

export type FilterClause = { id: string; field: string; operator: string; values: string[]; join?: "AND" | "OR"; negated?: boolean };
export type FilterField = { id: string; label: string; type: "text" | "select" | "date"; options?: string[]; optionLabels?: Record<string, string>; operators?: string[] };
type SavedView = { id: string; name: string; clauses: FilterClause[]; owner: "system" | "personal" | "shared"; creator: string };

const BUILT_IN_VIEWS: Record<string, SavedView[]> = {
  jobs: [
    { id: "my-jobs", name: "My Jobs", clauses: [], owner: "system", creator: "System" },
  ],
  candidates: [{ id: "my-candidates", name: "My Candidates", clauses: [], owner: "system", creator: "System" }],
  leave: [{ id: "my-jobs", name: "All requests", clauses: [], owner: "system", creator: "System" }],
};

const FIELD_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  status: ListFilter,
  title: Search,
  name: CircleUserRound,
  department: Tag,
  type: Tag,
  location: MapPin,
  candidate: CircleUserRound,
  person: CircleUserRound,
  outcome: ListFilter,
  date: CalendarDays,
  created: CalendarDays,
  from: CalendarDays,
};

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

function operatorLabel(operator: string) {
  return operator === "equals" ? "is" : operator;
}

export function matchesFilters<T>(item: T, clauses: FilterClause[], fields: FilterField[]) {
  const matchesClause = (clause: FilterClause) => {
    const field = fields.find((candidate) => candidate.id === clause.field);
    if (!field) return true;
    const raw = (item as Record<string, unknown>)[field.id];
    const value = raw == null ? "" : String(raw).toLowerCase();
    const normalizeDate = (date: string) => date.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1").toLowerCase();
    const choices = clause.values.map((choice) => (field.type === "date" ? normalizeDate(choice) : choice.toLowerCase()));
    if (!choices.length) return true;
    let result = clause.operator === "contains" ? choices.some((choice) => value.includes(choice))
      : clause.operator === "does not contain" ? choices.every((choice) => !value.includes(choice))
      : clause.operator === "is after" ? value > choices[0]
      : clause.operator === "is before" ? value < choices[0]
      : clause.operator === "is not" ? !choices.includes(value)
      : choices.includes(value);
    if (clause.negated) result = !result;
    return result;
  };
  return clauses.slice(1).reduce((result, clause) => clause.join === "OR" ? result || matchesClause(clause) : result && matchesClause(clause), clauses.length ? matchesClause(clauses[0]) : true);
}

export function SavedFilterBar({
  scope,
  fields,
  clauses,
  onClausesChange,
  onUndoClear,
  canSeeShared = false,
  onViewChange,
  compact = false,
  search,
}: {
  scope: "jobs" | "candidates" | "leave" | string;
  fields: FilterField[];
  clauses: FilterClause[];
  onClausesChange: (next: FilterClause[]) => void;
  onUndoClear?: (previous: FilterClause[]) => void;
  canSeeShared?: boolean;
  onViewChange?: (viewId: string) => void;
  compact?: boolean;
  /** Optional search field shown at the end of the saved-filter row (after "Save as New"). */
  search?: React.ReactNode;
}) {
  const { notify, notifyAction } = useToast();
  const [savedViews, setSavedViews] = useState<SavedView[]>(BUILT_IN_VIEWS[scope] ?? BUILT_IN_VIEWS.candidates);
  const [activeView, setActiveView] = useState("new");
  const [collapsed, setCollapsed] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  // With a search field the bar is drawn as in Figma (Hiring / Job filter bar body): a white card, DS buttons, no Advanced switch.
  const card = Boolean(search);
  const [editor, setEditor] = useState<"new" | string | null>(null);
  const [editField, setEditField] = useState(fields[0]?.id ?? "");
  const [editOperator, setEditOperator] = useState("equals");
  const [editValues, setEditValues] = useState<string[]>([]);
  const [valueText, setValueText] = useState("");
  const [valueDrafts, setValueDrafts] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const savePanelRef = useRef<HTMLDivElement>(null);
  useClickOutside(savePanelRef, saveOpen, () => setSaveOpen(false), "[data-save-filter-trigger]");
  const [deleteTarget, setDeleteTarget] = useState<SavedView | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletedViewIds, setDeletedViewIds] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const activeSavedView = savedViews.find((view) => view.id === activeView);
  const baseline = activeSavedView?.clauses ?? [];
  const isDirty = Boolean(activeSavedView && JSON.stringify(clauses) !== JSON.stringify(baseline));
  const showFilterAction = activeView === "new"
    ? clauses.length > 0
    : Boolean(activeSavedView && activeSavedView.owner !== "system");
  const field = fields.find((item) => item.id === editField) ?? fields[0];
  const scopePrefix = scope === "jobs" ? "Job’s" : scope === "candidates" ? "Candidate’s" : scope === "leave" ? "Leave request’s" : "Record’s";
  const operators = field?.operators ?? (field?.type === "text" ? ["contains", "does not contain", "equals", "is not"] : ["equals", "is not"]);
  const canSaveName = saveName.trim().length > 0 && saveName.trim().length <= 30 && !savedViews.some((view) => view.name.toLowerCase() === saveName.trim().toLowerCase());

  useEffect(() => {
    try {
      const stored = localStorage.getItem(`saved-filter-views:${scope}`);
      if (stored) {
        const parsed = JSON.parse(stored) as SavedView[] | { views?: SavedView[]; deletedViewIds?: string[] };
        const builtIns = BUILT_IN_VIEWS[scope] ?? BUILT_IN_VIEWS.candidates;
        const hiddenIds = Array.isArray(parsed) ? [] : parsed.deletedViewIds ?? [];
        const customViews = Array.isArray(parsed) ? parsed : parsed.views ?? [];
        // Hydrate browser storage after mount to avoid a server/client storage mismatch.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setDeletedViewIds(new Set(hiddenIds));
        setSavedViews([...builtIns.filter((view) => !hiddenIds.includes(view.id) && !customViews.some((custom) => custom.id === view.id)), ...customViews.filter((view) => view.owner !== "system" && !(scope === "jobs" && view.id === "epd"))]);
      }
    } catch {
      // Keep the built-in views when local storage is unavailable or malformed.
    }
    setLoaded(true);
  }, [scope]);

  useEffect(() => {
    if (!loaded) return;
    const custom = savedViews.filter((view) => view.owner !== "system");
    localStorage.setItem(`saved-filter-views:${scope}`, JSON.stringify({ views: custom, deletedViewIds: [...deletedViewIds] }));
  }, [deletedViewIds, loaded, savedViews, scope]);

  const openEditor = (target: "new" | FilterClause) => {
    const selectedField = target === "new" ? fields[0] : fields.find((item) => item.id === target.field);
    setEditor(target === "new" ? "new" : target.id);
    setEditingId(target === "new" ? null : target.id);
    setEditField(target === "new" ? fields[0]?.id ?? "" : target.field);
    setEditOperator(target === "new" ? "equals" : target.operator);
    setEditValues(target === "new" || selectedField?.type !== "select" ? [] : target.values);
    setValueText(target !== "new" && selectedField?.type !== "select" ? target.values.join(", ") : "");
  };

  const applyClause = () => {
    const values = [...editValues, ...valueText.split(",").map((item) => item.trim()).filter(Boolean)];
    if (!field || !values.length) return;
    const clause = { id: editingId ?? newId(), field: field.id, operator: editOperator, values };
    onClausesChange(editingId ? clauses.map((item) => item.id === editingId ? clause : item) : [...clauses, clause]);
    setEditor(null);
  };

  const updateClause = (id: string, update: Partial<FilterClause>) => onClausesChange(clauses.map((clause) => clause.id === id ? { ...clause, ...update } : clause));
  const addConditionValue = (id: string) => {
    const value = valueDrafts[id]?.trim();
    if (!value) return;
    const clause = clauses.find((item) => item.id === id);
    if (!clause) return;
    updateClause(id, { values: [...clause.values, value] });
    setValueDrafts((items) => ({ ...items, [id]: "" }));
  };

  const chooseView = (view: SavedView) => {
    setActiveView(view.id);
    onViewChange?.(view.id);
    onClausesChange(view.clauses.map((clause) => ({ ...clause, values: [...clause.values] })));
    setEditor(null);
  };

  const saveAsNew = () => {
    if (!canSaveName) return;
    const view: SavedView = { id: newId(), name: saveName.trim(), clauses: clauses.map((clause) => ({ ...clause, values: [...clause.values] })), owner: "personal", creator: "You" };
    setSavedViews((items) => [...items, view]);
    setActiveView(view.id);
    onViewChange?.(view.id);
    setSaveOpen(false);
    setSaveName("");
    notify("Filter saved");
  };

  const saveChanges = () => {
    if (!activeSavedView || activeSavedView.owner === "system") return;
    setSavedViews((items) => items.map((view) => view.id === activeView ? { ...view, clauses: clauses.map((clause) => ({ ...clause, values: [...clause.values] })) } : view));
    notify("Filter changes saved");
  };

  const clearFilters = () => {
    const previous = clauses.map((clause) => ({ ...clause, values: [...clause.values] }));
    onClausesChange([]);
    if (activeView !== "new") setActiveView("new");
    onViewChange?.("new");
    if (previous.length) notifyAction("Filters cleared", "Undo", () => onUndoClear?.(previous));
    else notify("Filters cleared");
  };

  const confirmDelete = () => {
    if (!deleteTarget || deleteTarget.owner === "system") return;
    const removed = deleteTarget;
    setSavedViews((items) => items.filter((view) => view.id !== removed.id));
    if ((BUILT_IN_VIEWS[scope] ?? []).some((view) => view.id === removed.id)) {
      setDeletedViewIds((items) => new Set([...items, removed.id]));
    }
    setActiveView("new");
    onViewChange?.("new");
    onClausesChange([]);
    setDeleteDialogOpen(false);
    setDeleteTarget(null);
    notify(`Filter '${removed.name}' deleted`);
  };

  return (
    <section className={cn("relative", card ? "rounded-ds-lg bg-ds-bg-container p-ds-base" : compact ? "border-b border-ds-border pb-ds-xs" : "rounded-ds-xl border border-ds-border bg-ds-bg-container shadow-ds-tertiary")} aria-label="Saved filters">
      <div className={cn("flex flex-wrap items-center justify-between gap-ds-xs", card ? "" : "min-h-ds-xxl", compact ? "bg-transparent px-0" : "rounded-t-ds-xl border-b border-ds-border bg-ds-fill-alter px-ds-base")}>
        <div className={cn("flex min-w-0 flex-wrap items-center", card ? "gap-ds-xs" : "gap-ds-xxs")}>
          {compact ? <div className="relative"><Button type="button" variant="secondary" size={card ? "default" : "sm"} data-filter-editor-trigger aria-current={activeView === "new" ? "page" : undefined} aria-expanded={editor === "new"} onClick={() => { setActiveView("new"); onViewChange?.("new"); if (editor === "new") setEditor(null); else openEditor("new"); }} className="min-h-ds-control"><Filter className="h-ds-base w-ds-base" />Filter</Button>{editor === "new" ? <FilterEditor fields={fields} field={field} editField={editField} setEditField={setEditField} operators={operators} operator={editOperator} setOperator={setEditOperator} options={field?.options} optionLabels={field?.optionLabels} values={editValues} setValues={setEditValues} valueText={valueText} setValueText={setValueText} onApply={applyClause} onCancel={() => setEditor(null)} /> : null}</div> : (<button type="button" aria-current={activeView === "new" ? "page" : undefined} onClick={() => { setActiveView("new"); onViewChange?.("new"); }} className={cn("inline-flex min-h-ds-control-lg items-center gap-ds-xs rounded-t-ds-lg px-ds-sm text-ds-base font-ds-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary", activeView === "new" ? "-mb-px border border-b-ds-bg-container border-ds-border bg-ds-bg-container text-ds-text" : "text-ds-text-secondary hover:bg-white/70 active:bg-ds-primary-bg")}>
            <Filter className="h-ds-base w-ds-base text-ds-primary-text-active" /> New Filter
          </button>)}
          {savedViews.filter((view) => view.owner === "system" || (view.owner === "shared" && canSeeShared) || (view.owner === "personal" && view.creator === "You")).map((view) => (
            <React.Fragment key={view.id}>
              {card ? null : <span className="h-ds-md w-px bg-ds-primary-bg-hover" aria-hidden="true" />}
              {card ? <Button type="button" variant="text" aria-current={activeView === view.id ? "page" : undefined} onClick={() => chooseView(view)} className={activeView === view.id ? "bg-ds-bg-text-hover" : undefined}>{view.name}{activeView === view.id && isDirty ? <span className="size-ds-xs rounded-ds-full bg-ds-primary" aria-label="Unsaved changes" title="Unsaved changes" /> : null}</Button> : <button type="button" aria-current={activeView === view.id ? "page" : undefined} onClick={() => chooseView(view)} className={cn("inline-flex min-h-ds-control-lg items-center gap-ds-xs rounded-ds-lg px-ds-sm text-ds-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary", activeView === view.id ? "bg-ds-bg-container text-ds-text shadow-ds-tertiary ring-1 ring-ds-primary-border" : "text-ds-text-secondary hover:bg-white/70 hover:text-ds-text active:bg-ds-primary-bg")}>{view.name}{activeView === view.id && isDirty ? <span className="h-ds-xs w-ds-xs rounded-ds-full bg-ds-primary" aria-label="Unsaved changes" title="Unsaved changes" /> : null}</button>}
            </React.Fragment>
          ))}
          {card ? <Button type="button" variant="dashed" data-save-filter-trigger onClick={() => { setSaveName(""); setSaveOpen((value) => !value); }}><Plus className="size-ds-base" aria-hidden="true" />Save as New</Button> : <button type="button" data-save-filter-trigger onClick={() => { setSaveName(""); setSaveOpen((value) => !value); }} className="ml-ds-xxs inline-flex min-h-ds-control items-center rounded-ds-lg border border-ds-border bg-ds-bg-container px-ds-sm text-ds-base font-ds-strong text-ds-primary-text-active shadow-ds-tertiary hover:bg-ds-primary-bg active:bg-ds-primary-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary">+ Save as New</button>}
          {search ? <div className="w-ds-list-content">{search}</div> : null}
        </div>
        <div className={cn("flex items-center gap-ds-xs pr-ds-xxs", card && "hidden")}>
          <button type="button" role="switch" aria-checked={advanced} onClick={() => setAdvanced((value) => !value)} className="inline-flex min-h-ds-control items-center gap-ds-xs rounded-ds-base px-ds-xs text-ds-base font-normal text-ds-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"><span>Advanced</span><span className={cn("relative h-ds-md w-ds-control shrink-0 rounded-ds-full transition-colors", advanced ? "bg-ds-primary" : "bg-ds-primary-bg-hover")}><span className={cn("absolute left-ds-xxs top-ds-xxs h-ds-base w-ds-base rounded-ds-full bg-ds-bg-container shadow-ds-tertiary transition-transform", advanced ? "translate-x-4" : "translate-x-0")} /></span></button>
          <button type="button" aria-label={collapsed ? "Expand filter bar" : "Collapse filter bar"} onClick={() => setCollapsed((value) => !value)} className="grid h-ds-control w-ds-control place-items-center rounded-ds-lg text-ds-primary-text-active hover:bg-ds-bg-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary">{collapsed ? <ChevronDown className="h-ds-base w-ds-base" /> : <ChevronUp className="h-ds-base w-ds-base" />}</button>
        </div>
      </div>

      {!collapsed ? <>
        {advanced ? <div className={cn("grid gap-ds-sm", compact ? "pt-ds-sm" : "p-ds-sm sm:p-ds-base")} aria-label="Advanced filter conditions">
          <div className="flex items-center justify-between gap-ds-sm">
            <div className="flex items-center gap-ds-xs">
              <Select aria-label="Filter logic" value={clauses[0]?.join === "OR" ? "OR" : "AND"} onChange={(event) => onClausesChange(clauses.map((clause) => ({ ...clause, join: event.target.value as "AND" | "OR" })))} className="h-ds-xl w-ds-dropdown border-ds-border bg-ds-bg-container px-ds-sm text-ds-sm font-ds-strong text-ds-text"><option value="AND">All are true:</option><option value="OR">Any are true:</option></Select>
              <details className="relative"><summary aria-label="Root filter options" className="grid h-ds-xl w-ds-xl cursor-pointer list-none place-items-center rounded-ds-base text-ds-text-secondary hover:bg-ds-fill-tertiary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"><EllipsisVertical className="h-ds-base w-ds-base" /></summary><div role="menu" className="absolute left-0 top-ds-control-lg z-30 grid min-w-ds-dropdown gap-ds-xxs rounded-ds-lg border border-ds-border bg-ds-bg-container p-ds-xs shadow-ds-secondary"><button type="button" role="menuitem" onClick={() => { onClausesChange([]); }} className="rounded-ds-base px-ds-sm py-ds-xs text-left text-ds-sm text-ds-text hover:bg-ds-primary-bg">Clear conditions</button></div></details>
            </div>
            {showFilterAction ? <button type="button" aria-label={activeView === "new" ? "Clear filters" : "Delete saved filter"} title={activeView === "new" ? "Clear filters" : "Delete saved filter"} onClick={() => { if (activeView === "new") clearFilters(); else if (activeSavedView) { setDeleteTarget(activeSavedView); setDeleteDialogOpen(true); } }} className="grid h-ds-xl w-ds-xl place-items-center rounded-ds-base text-ds-red-7 hover:bg-ds-error-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"><Trash2 className="h-ds-base w-ds-base" /></button> : null}
          </div>

          <div className="grid gap-ds-sm">
            {clauses.map((clause) => {
              const clauseField = fields.find((item) => item.id === clause.field);
              const Icon = FIELD_ICONS[clause.field] ?? Filter;
              const label = clause.field === "title" ? `${scopePrefix} Title` : clause.field === "hiringTeam" ? `${scopePrefix} Hiring Manager` : `${scopePrefix} ${clauseField?.label ?? clause.field}`;
              return <div key={clause.id} className="ml-ds-xs border-l border-ds-border pl-ds-base sm:ml-ds-md sm:pl-ds-md">
                <div className="flex flex-wrap items-center gap-ds-xs">
                  <button type="button" data-filter-editor-trigger onClick={() => openEditor(clause)} className="inline-flex min-h-ds-xl items-center gap-ds-xs rounded-ds-base border border-ds-border bg-ds-bg-container px-ds-sm text-ds-sm font-ds-strong text-ds-text hover:bg-ds-fill-alter focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"><Icon className="h-ds-base w-ds-base text-ds-text-secondary" />{label}</button>
                  <details className="relative"><summary aria-label={`Options for ${clauseField?.label ?? clause.field}`} className="grid h-ds-xl w-ds-xl cursor-pointer list-none place-items-center rounded-ds-base text-ds-text-secondary hover:bg-ds-fill-tertiary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"><EllipsisVertical className="h-ds-base w-ds-base" /></summary><div role="menu" className="absolute left-0 top-ds-control-lg z-30 grid min-w-ds-sidebar-sm gap-ds-xxs rounded-ds-lg border border-ds-border bg-ds-bg-container p-ds-xs shadow-ds-secondary"><button type="button" role="menuitem" onClick={() => updateClause(clause.id, { negated: !clause.negated })} className="rounded-ds-base px-ds-sm py-ds-xs text-left text-ds-sm text-ds-text hover:bg-ds-primary-bg">{clause.negated ? "Remove NOT group" : "Wrap in NOT group"}</button><button type="button" role="menuitem" data-filter-editor-trigger onClick={() => openEditor("new")} className="rounded-ds-base px-ds-sm py-ds-xs text-left text-ds-sm text-ds-text hover:bg-ds-primary-bg">Add condition</button><button type="button" role="menuitem" onClick={() => onClausesChange(clauses.filter((item) => item.id !== clause.id))} className="rounded-ds-base px-ds-sm py-ds-xs text-left text-ds-sm text-ds-red-7 hover:bg-ds-error-bg">Remove field</button></div></details>
                </div>
                <div className={cn("ml-ds-sm mt-ds-xs border-l pl-ds-base sm:ml-ds-md", clause.negated ? "border-ds-border" : "border-transparent")}>
                  {clause.negated ? <div className="mb-ds-xs inline-flex min-h-ds-control items-center rounded-ds-base bg-ds-fill-tertiary px-ds-sm text-ds-sm font-normal text-ds-text">The following is not true:</div> : null}
                  <div className="flex flex-wrap items-center gap-ds-xs">
                    <Select aria-label={`${clauseField?.label ?? clause.field} operator`} value={clause.operator} onChange={(event) => updateClause(clause.id, { operator: event.target.value })} className="h-ds-xl w-ds-input-number border-ds-border bg-ds-bg-container px-ds-xs text-ds-sm text-ds-text"><option value="equals">is</option><option value="is not">is not</option><option value="contains">contains</option><option value="does not contain">does not contain</option></Select>
                    {clause.values.map((value, index) => <React.Fragment key={`${value}-${index}`}>{index > 0 ? <span className="px-ds-xxs text-ds-xxs font-ds-strong text-ds-text-secondary">OR</span> : null}<span className="inline-flex min-h-ds-xl items-center gap-ds-xs rounded-ds-base border border-ds-border bg-ds-bg-container px-ds-sm text-ds-sm text-ds-text">{clauseField?.optionLabels?.[value] ?? value}<button type="button" aria-label={`Remove ${value}`} onClick={() => updateClause(clause.id, { values: clause.values.filter((item, itemIndex) => itemIndex !== index) })} className="grid h-ds-md w-ds-md place-items-center rounded-ds-sm text-ds-text-secondary hover:bg-ds-fill-alter focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"><X className="h-ds-sm w-ds-sm" /></button></span></React.Fragment>)}
                    <Input aria-label={`Add ${clauseField?.label ?? clause.field} value`} list={clauseField?.options?.length ? `advanced-options-${scope}-${clause.id}` : undefined} value={valueDrafts[clause.id] ?? ""} onChange={(event) => setValueDrafts((items) => ({ ...items, [clause.id]: event.target.value }))} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addConditionValue(clause.id); } }} onBlur={() => addConditionValue(clause.id)} placeholder={clause.field === "hiringTeam" ? "Search for user…" : clause.values.length ? "Add value…" : "Enter value…"} className="h-ds-xl w-[min(var(--spacing-ds-list-content),100%)] border-ds-border bg-ds-bg-container text-ds-sm text-ds-text placeholder:text-ds-text-secondary" />
                    {clauseField?.options?.length ? <datalist id={`advanced-options-${scope}-${clause.id}`}>{clauseField.options.map((option) => <option key={option} value={option}>{clauseField.optionLabels?.[option] ?? option}</option>)}</datalist> : null}
                    <details className="relative"><summary aria-label={`More condition options for ${clauseField?.label ?? clause.field}`} className="grid h-ds-xl w-ds-xl cursor-pointer list-none place-items-center rounded-ds-base text-ds-text-secondary hover:bg-ds-fill-tertiary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"><EllipsisVertical className="h-ds-base w-ds-base" /></summary><div role="menu" className="absolute left-0 top-ds-control-lg z-30 grid min-w-ds-dropdown gap-ds-xxs rounded-ds-lg border border-ds-border bg-ds-bg-container p-ds-xs shadow-ds-secondary"><button type="button" role="menuitem" onClick={() => updateClause(clause.id, { negated: !clause.negated })} className="rounded-ds-base px-ds-sm py-ds-xs text-left text-ds-sm text-ds-text hover:bg-ds-primary-bg">{clause.negated ? "Remove NOT" : "Wrap in NOT"}</button><button type="button" role="menuitem" onClick={() => onClausesChange(clauses.filter((item) => item.id !== clause.id))} className="rounded-ds-base px-ds-sm py-ds-xs text-left text-ds-sm text-ds-red-7 hover:bg-ds-error-bg">Remove condition</button></div></details>
                  </div>
                </div>
                {editor === clause.id ? <FilterEditor fields={fields} field={field} editField={editField} setEditField={setEditField} operators={operators} operator={editOperator} setOperator={setEditOperator} options={field?.options} optionLabels={field?.optionLabels} values={editValues} setValues={setEditValues} valueText={valueText} setValueText={setValueText} onApply={applyClause} onCancel={() => setEditor(null)} /> : null}
              </div>;
            })}
            {!compact ? <Button type="button" variant="ghost" data-filter-editor-trigger onClick={() => openEditor("new")} className="h-ds-xl w-fit px-ds-sm text-ds-sm font-ds-strong text-ds-primary-text-active">+ Add Field to Match</Button> : null}
          </div>
          {isDirty ? <div className="flex justify-end gap-ds-xs border-t border-ds-border pt-ds-sm">{activeSavedView?.owner !== "system" ? <Button type="button" variant="secondary" size="sm" onClick={saveChanges}>Save changes</Button> : null}<Button type="button" variant="ghost" size="sm" onClick={() => activeSavedView && chooseView(activeSavedView)}>Discard</Button></div> : null}
          {editor === "new" ? <FilterEditor fields={fields} field={field} editField={editField} setEditField={setEditField} operators={operators} operator={editOperator} setOperator={setEditOperator} options={field?.options} optionLabels={field?.optionLabels} values={editValues} setValues={setEditValues} valueText={valueText} setValueText={setValueText} onApply={applyClause} onCancel={() => setEditor(null)} /> : null}
        </div> : <div className={cn("flex flex-wrap items-center gap-ds-xs", card && !clauses.length && "hidden", compact ? "pt-ds-xs" : "min-h-ds-layout-header p-ds-base")}>
          {!compact ? <div className="relative">
            <Button type="button" data-filter-editor-trigger onClick={() => openEditor("new")} className="min-h-ds-control rounded-ds-lg bg-ds-primary px-ds-base text-ds-base text-ds-text-light-solid hover:bg-ds-primary-hover active:bg-ds-primary-hover focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-ds-primary"><Filter className="h-ds-base w-ds-base" />{advanced ? "+ Add Field to Match" : "+ Filter"}</Button>
            {editor === "new" ? <FilterEditor fields={fields} field={field} editField={editField} setEditField={setEditField} operators={operators} operator={editOperator} setOperator={setEditOperator} options={field?.options} optionLabels={field?.optionLabels} values={editValues} setValues={setEditValues} valueText={valueText} setValueText={setValueText} onApply={applyClause} onCancel={() => setEditor(null)} /> : null}
          </div> : null}
          {clauses.map((clause, clauseIndex) => {
            const clauseField = fields.find((item) => item.id === clause.field);
            const Icon = FIELD_ICONS[clause.field] ?? Filter;
            return <div key={clause.id} className="relative flex flex-wrap items-center gap-ds-xs">
              {advanced && clauseIndex > 0 ? <Select aria-label={`Join condition ${clauseIndex + 1}`} value={clause.join ?? "AND"} onChange={(event) => updateClause(clause.id, { join: event.target.value as "AND" | "OR" })} className="h-ds-xl w-ds-menu-collapsed px-ds-xs text-ds-sm font-ds-strong"><option>AND</option><option>OR</option></Select> : null}
              {advanced && clause.negated ? <span className="basis-full pl-ds-md text-ds-sm font-ds-strong text-ds-text-secondary">The following is not true:</span> : null}
              {advanced ? <button type="button" aria-pressed={Boolean(clause.negated)} onClick={() => updateClause(clause.id, { negated: !clause.negated })} className={cn("min-h-ds-xl rounded-ds-base border px-ds-xs text-ds-sm font-ds-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary", clause.negated ? "border-ds-primary bg-ds-primary-bg text-ds-primary-text-active" : "border-ds-border bg-ds-bg-container text-ds-text-secondary")}>NOT</button> : null}
              <div className={cn("group flex min-h-ds-control max-w-full flex-wrap items-center gap-x-ds-xs gap-y-ds-xxs rounded-ds-lg border border-ds-border bg-ds-primary-bg px-ds-sm py-ds-xs text-ds-base text-ds-text hover:border-ds-primary focus-within:ring-2 focus-within:ring-ds-primary", advanced && clause.negated ? "ml-ds-md border-l-(length:--ds-line-width-bold) border-l-ds-primary" : "")} title={`${clauseField?.label ?? clause.field} ${operatorLabel(clause.operator)} ${clause.values.join(" OR ")}`}>
                <button type="button" data-filter-editor-trigger onClick={() => openEditor(clause)} aria-label={`Edit ${clauseField?.label ?? clause.field} filter`} className="inline-flex min-h-ds-xl flex-wrap items-center gap-ds-xs rounded-ds-sm text-left active:bg-ds-primary-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"><Icon className="h-ds-base w-ds-base shrink-0 text-ds-primary-text-active" /><strong className="text-ds-text">{clauseField?.label ?? clause.field}</strong><em className="text-ds-primary-text-active">{operatorLabel(clause.operator)}</em>{clause.values.map((value, index) => <React.Fragment key={`${value}-${index}`}>{index ? <span className="rounded-ds-base bg-ds-primary-bg px-ds-xs py-ds-xxs text-ds-xs font-ds-strong text-ds-text-secondary">OR</span> : null}<span className="break-words text-ds-text">{clauseField?.optionLabels?.[value] ?? value}</span></React.Fragment>)}</button>
                <button type="button" aria-label={`Remove ${clauseField?.label ?? clause.field} filter`} onClick={() => onClausesChange(clauses.filter((item) => item.id !== clause.id))} className="ml-ds-xxs grid h-ds-xl w-ds-xl shrink-0 place-items-center rounded-ds-base text-ds-text-secondary opacity-0 transition-opacity hover:bg-ds-bg-container hover:text-ds-text active:bg-ds-primary-bg focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary group-hover:opacity-100"><X className="h-ds-base w-ds-base" /></button>
              </div>
              {editor === clause.id ? <FilterEditor fields={fields} field={field} editField={editField} setEditField={setEditField} operators={operators} operator={editOperator} setOperator={setEditOperator} options={field?.options} optionLabels={field?.optionLabels} values={editValues} setValues={setEditValues} valueText={valueText} setValueText={setValueText} onApply={applyClause} onCancel={() => setEditor(null)} /> : null}
            </div>;
          })}
          <div className="ml-auto flex items-center gap-ds-xxs">
            {isDirty ? <>{activeSavedView?.owner !== "system" ? <Button type="button" variant="secondary" size="sm" onClick={saveChanges}>Save changes</Button> : null}<Button type="button" variant="ghost" size="sm" onClick={() => activeSavedView && chooseView(activeSavedView)}>Discard</Button></> : null}
            {showFilterAction ? <button type="button" aria-label={activeView === "new" ? "Clear filters" : "Delete saved filter"} title={activeView === "new" ? "Clear filters" : "Delete saved filter"} onClick={() => { if (activeView === "new") clearFilters(); else if (activeSavedView) { setDeleteTarget(activeSavedView); setDeleteDialogOpen(true); } }} className="grid h-ds-control w-ds-control place-items-center rounded-ds-lg text-ds-red-7 hover:bg-ds-error-bg active:bg-ds-primary-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-primary"><Trash2 className="h-ds-base w-ds-base" /></button> : null}
          </div>
        </div>
      }</> : null}

      {saveOpen ? <div ref={savePanelRef} className="absolute left-ds-base top-ds-xxl z-40 w-[min(var(--spacing-ds-sidebar-lg),calc(100vw-var(--spacing-ds-control-lg)))] rounded-ds-xl border border-ds-border bg-ds-bg-container p-ds-base shadow-ds-secondary" role="dialog" aria-label="Save filter as new"><label htmlFor={`saved-filter-name-${scope}`} className="mb-ds-xs block text-ds-base font-ds-strong text-ds-text">Filter name</label><Input autoFocus id={`saved-filter-name-${scope}`} value={saveName} maxLength={30} onChange={(event) => setSaveName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && canSaveName) saveAsNew(); if (event.key === "Escape") setSaveOpen(false); }} placeholder="Enter a name" aria-invalid={saveName.length > 0 && !canSaveName} aria-describedby={`saved-filter-hint-${scope}`} className="h-ds-control"/><p id={`saved-filter-hint-${scope}`} className={cn("mt-ds-xs text-ds-sm", saveName.length > 0 && !canSaveName ? "text-ds-red-7" : "text-ds-text-secondary")}>{saveName.length > 30 ? "Name must be 30 characters or fewer." : savedViews.some((view) => view.name.toLowerCase() === saveName.trim().toLowerCase()) ? "A filter with this name already exists." : `${saveName.length}/30`}</p><div className="mt-ds-sm flex justify-end gap-ds-xs"><Button type="button" size="sm" variant="secondary" onClick={() => setSaveOpen(false)}>Cancel</Button><Button type="button" size="sm" onClick={saveAsNew} disabled={!canSaveName}>Save</Button></div></div> : null}

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}><DialogContent className="max-w-ds-modal-dialog"><DialogHeader><DialogTitle>Delete filter &apos;{deleteTarget?.name}&apos;?</DialogTitle><DialogDescription>This only removes the saved view, not any data.</DialogDescription></DialogHeader><DialogFooter><Button variant="secondary" onClick={() => setDeleteDialogOpen(false)}>Cancel</Button><Button variant="danger" onClick={confirmDelete}>Delete</Button></DialogFooter></DialogContent></Dialog>
    </section>
  );
}

function FilterEditor({
  fields, field, editField, setEditField, operators, operator, setOperator, options, optionLabels, values, setValues, valueText, setValueText, onApply, onCancel,
}: {
  fields: FilterField[]; field?: FilterField; editField: string; setEditField: (value: string) => void; operators: string[]; operator: string; setOperator: (value: string) => void; options?: string[]; optionLabels?: Record<string, string>; values: string[]; setValues: (value: string[]) => void; valueText: string; setValueText: (value: string) => void; onApply: () => void; onCancel: () => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  useClickOutside(editorRef, true, onCancel, "[data-filter-editor-trigger]");

  return (
    <div ref={editorRef} onKeyDown={(event) => { if (event.key === "Escape") onCancel(); }} className="absolute left-0 top-[calc(100%+var(--spacing-ds-xs))] z-40 grid w-[min(var(--spacing-ds-sidebar-lg),calc(100vw-var(--spacing-ds-control-lg)))] gap-ds-sm rounded-ds-xl border border-ds-border bg-ds-bg-container p-ds-base shadow-ds-secondary" role="dialog" aria-label="Edit filter">
      <label className="grid gap-ds-xxs text-ds-sm font-ds-strong text-ds-text-secondary">Field
        <Select autoFocus value={editField} onChange={(event) => { setEditField(event.target.value); setOperator("equals"); setValues([]); setValueText(""); }} className="h-ds-control text-ds-base">{fields.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</Select>
      </label>
      <label className="grid gap-ds-xxs text-ds-sm font-ds-strong text-ds-text-secondary">Operator
        <Select value={operator} onChange={(event) => setOperator(event.target.value)} className="h-ds-control text-ds-base">{operators.map((item) => <option key={item} value={item}>{operatorLabel(item)}</option>)}</Select>
      </label>
      <div className="grid gap-ds-xxs text-ds-sm font-ds-strong text-ds-text-secondary">Value
        {options?.length ? (
          <div className="grid max-h-ds-steps-desc gap-ds-xxs overflow-y-auto rounded-ds-lg border border-ds-border p-ds-xs">
            {options.map((option) => <label key={option} className="flex min-h-ds-xl items-center gap-ds-xs rounded-ds-base px-ds-xxs text-ds-base font-normal text-ds-text hover:bg-ds-primary-bg"><input type="checkbox" checked={values.includes(option)} onChange={(event) => setValues(event.target.checked ? [...values, option] : values.filter((item) => item !== option))} className="h-ds-base w-ds-base accent-ds-primary" />{optionLabels?.[option] ?? option}</label>)}
          </div>
        ) : (
          <Input type="text" value={valueText} onChange={(event) => setValueText(event.target.value)} placeholder={field?.type === "date" ? "dd/mm/yyyy" : "Separate multiple values with commas"} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onApply(); } }} className="h-ds-control text-ds-base" />
        )}
      </div>
      <p className="text-ds-sm text-ds-text-secondary">Multiple values match any value (OR).</p>
      <div className="flex justify-end gap-ds-xs"><Button type="button" size="sm" variant="secondary" onClick={onCancel}>Cancel</Button><Button type="button" size="sm" onClick={onApply} disabled={!values.length && !valueText.trim()}>Apply filter</Button></div>
    </div>
  );
}
