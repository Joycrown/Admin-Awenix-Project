import { useState } from "react";
import { toast } from "react-toastify";
import { Automation, AutomationForm, errorMessage, Trigger } from "../utils/campaigns";
import CampaignResults from "./campaignResults";

const details: Record<Trigger, { title: string; explanation: string; numberLabel?: string }> = {
  unfinished: {
    title: "Unfinished order",
    explanation: "For customers who ordered but haven't submitted payment details.",
    numberLabel: "Hours to wait after the order",
  },
  reorder: {
    title: "Time to reorder",
    explanation:
      "For customers who have gone longer than usual without ordering. Needs orders on at least 3 different days to learn their habit.",
  },
  welcome: {
    title: "Welcome",
    explanation: "For new customers who haven't placed a first order.",
    numberLabel: "Days to wait after sign-up",
  },
};

interface AutomationCardProps {
  automation: Automation;
  canEdit: boolean;
  onSave: (form: AutomationForm) => Promise<unknown>;
}

function AutomationCard({ automation, canEdit, onSave }: AutomationCardProps) {
  const { trigger, on, number, subject, body, due_now, results } = automation;
  const { title, explanation, numberLabel } = details[trigger];
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ number, subject, body });

  const save = async (next: AutomationForm) => {
    setSaving(true);
    try {
      await onSave(next);
      setEditing(false);
      toast.success(next.on ? `${title} is on` : `${title} is off`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded shadow-sm p-4 space-y-4">
      <div className="flex justify-between gap-4">
        <div>
          <h3 className="font-medium text-base">{title}</h3>
          <p className="text-gray-500">{explanation}</p>
        </div>
        <span className={`font-medium ${on ? "text-green-700" : "text-gray-500"}`}>
          {on ? "On" : "Off"}
        </span>
      </div>

      <CampaignResults results={results} />
      {!on && (
        <p>
          {due_now === 1 ? "1 customer" : `${due_now} customers`} would get this now if it were on.
        </p>
      )}

      {editing && (
        <div className="space-y-3">
          {numberLabel && (
            <label className="block space-y-1">
              <span>{numberLabel}</span>
              <input
                type="number"
                min={1}
                max={60}
                className="block border border-default-700 rounded p-2 w-24"
                value={form.number || ""}
                onChange={(e) => setForm({ ...form, number: Number(e.target.value) })}
              />
            </label>
          )}
          <label className="block space-y-1">
            <span>Email subject</span>
            <input
              className="block border border-default-700 rounded p-2 w-full"
              maxLength={120}
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
            />
          </label>
          <label className="block space-y-1">
            <span>Message ({"{name}"} becomes the customer's name)</span>
            <textarea
              className="block border border-default-700 rounded p-2 w-full"
              rows={7}
              maxLength={5000}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
          </label>
        </div>
      )}

      {canEdit && (
        <div className="flex gap-3">
          {editing ? (
            <>
              <button
                disabled={saving || form.number < 1}
                onClick={() => save({ ...form, on })}
                className="px-4 py-2 bg-default-500 text-white rounded disabled:opacity-60"
              >
                Save
              </button>
              <button onClick={() => setEditing(false)} className="px-4 py-2">
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                disabled={saving}
                onClick={() => save({ number, subject, body, on: !on })}
                className={`px-4 py-2 rounded disabled:opacity-60 ${
                  on ? "border border-default-700" : "bg-default-500 text-white"
                }`}
              >
                {on ? "Turn off" : "Turn on"}
              </button>
              <button
                onClick={() => {
                  setForm({ number, subject, body });
                  setEditing(true);
                }}
                className="px-4 py-2 border border-default-700 rounded"
              >
                Edit message
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default AutomationCard;
