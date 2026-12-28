import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import {
  Audience,
  AudienceCount,
  audiences,
  buttons,
  campaignApi,
  CampaignForm,
  errorMessage,
  findBlank,
  ProductOption,
  templates,
} from "../utils/campaigns";
import { useAuthContext } from "../utils/authContext";
import { Modal } from "./serviceModal";

const inputClass = "block border border-default-700 rounded p-2 w-full bg-white";

interface CampaignEditorProps {
  initial: CampaignForm;
  id?: number;
  canSend: boolean;
  sendingEnabled: boolean;
  aiEnabled: boolean;
  onClose: () => void;
}

function CampaignEditor({
  initial,
  id: initialId,
  canSend,
  sendingEnabled,
  aiEnabled,
  onClose,
}: CampaignEditorProps) {
  const { user } = useAuthContext();
  const api = useMemo(() => campaignApi(user.accessToken), [user.accessToken]);
  const [form, setForm] = useState(initial);
  const [id, setId] = useState(initialId);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [count, setCount] = useState<AudienceCount | null>(null);
  const [note, setNote] = useState("");
  const [testEmail, setTestEmail] = useState("");
  const [busy, setBusy] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [sendLater, setSendLater] = useState(false);
  const [time, setTime] = useState("");

  const change = (changes: Partial<CampaignForm>) => setForm((prev) => ({ ...prev, ...changes }));

  useEffect(() => {
    api.products().then(setProducts).catch((error) => toast.error(errorMessage(error)));
  }, [api]);

  // Recount shortly after the group changes, ignoring answers that arrive too late
  const { audience, number, product_id } = form;
  useEffect(() => {
    setCount(null);
    if (audience === "bought" && !product_id) return;
    let current = true;
    const timer = setTimeout(() => {
      api
        .count({ audience, number, product_id })
        .then((result) => current && setCount(result))
        .catch((error) => current && toast.error(errorMessage(error)));
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [api, audience, number, product_id]);

  const run = async (name: string, action: () => Promise<void>) => {
    setBusy(name);
    try {
      await action();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy("");
    }
  };

  const save = async () => {
    const saved = await api.save({ ...form, name: form.name.trim() }, id);
    setId(saved.id);
    return saved.id;
  };

  const canSave = form.name.trim() !== "" && !busy;

  const review = () => {
    const blank = findBlank(form);
    if (blank) {
      toast.error(`Replace ${blank} before sending`);
      return;
    }
    setConfirming(true);
  };

  const send = () =>
    run("send", async () => {
      const campaignId = await save();
      await api.send(campaignId, sendLater ? new Date(time).toISOString() : undefined);
      toast.success(sendLater ? "Campaign scheduled" : "Campaign is on its way");
      onClose();
    });

  const applyText = (text: Pick<CampaignForm, "subject" | "body" | "banner_text">) => {
    const written = form.subject || form.body || form.banner_text;
    if (written && !window.confirm("Replace the message you have now?")) return;
    change(text);
  };

  const fill = (text: string) => text.split("{name}").join("Ada");

  const productSelect = (label: string, value: number | null, onChange: (id: number) => void) => (
    <select
      aria-label={label}
      className={inputClass}
      value={value ?? ""}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      <option value="" disabled>
        Choose a product
      </option>
      {products
        .filter(({ removed, id }) => !removed || id === value)
        .map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
    </select>
  );

  return (
    <div className="space-y-6 text-sm">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">{id ? "Edit campaign" : "New campaign"}</h1>
        <button onClick={onClose} className="underline">
          Back to campaigns
        </button>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="space-y-6">
          <section className="bg-white rounded shadow-sm p-4 space-y-4">
            <label className="block space-y-1">
              <span>Campaign name (only staff see this)</span>
              <input
                className={inputClass}
                maxLength={80}
                value={form.name}
                onChange={(e) => change({ name: e.target.value })}
              />
            </label>

            <label className="block space-y-1">
              <span>Who is it for?</span>
              <select
                className={inputClass}
                value={form.audience}
                onChange={(e) => {
                  const next = e.target.value as Audience;
                  const defaults = { lapsed: 30, top: 20 } as Partial<Record<Audience, number>>;
                  change({ audience: next, number: defaults[next] ?? null, product_id: null });
                }}
              >
                {Object.entries(audiences).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {(form.audience === "lapsed" || form.audience === "top") && (
              <label className="block space-y-1">
                <span>
                  {form.audience === "lapsed" ? "Days without an order" : "How many customers"}
                </span>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  className={`${inputClass} max-w-32`}
                  value={form.number ?? ""}
                  onChange={(e) => {
                    const value = Math.floor(Number(e.target.value));
                    change({ number: value >= 1 ? Math.min(value, 1000) : null });
                  }}
                />
              </label>
            )}
            {form.audience === "bought" &&
              productSelect("Product they bought", form.product_id, (product_id) =>
                change({ product_id })
              )}
            <p role="status" className="text-gray-600">
              {count
                ? `${count.customers} in this group. ${count.can_email} can be emailed now` +
                  (count.not_agreed ? `, ${count.not_agreed} haven't agreed to emails` : "") +
                  (count.emailed_recently
                    ? `, ${count.emailed_recently} were emailed in the last 7 days`
                    : "") +
                  "."
                : form.audience === "bought" && !form.product_id
                ? "Choose a product to see how many customers bought it."
                : "Counting customers..."}
            </p>
          </section>

          <section className="bg-white rounded shadow-sm p-4 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span>Start from:</span>
              {Object.entries(templates).map(([name, text]) => (
                <button
                  key={name}
                  onClick={() => applyText(text)}
                  className="px-3 py-1 border border-default-700 rounded"
                >
                  {name}
                </button>
              ))}
            </div>
            {aiEnabled && (
              <div className="flex gap-2">
                <input
                  aria-label="Note for AI"
                  className={inputClass}
                  maxLength={500}
                  placeholder="Or tell AI what to say, e.g. maize is back, 500 naira per kg"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <button
                  disabled={note.trim().length < 3 || busy !== ""}
                  onClick={() => run("ai", async () => applyText(await api.write(note.trim())))}
                  className="px-4 py-2 border border-default-500 text-default-500 rounded whitespace-nowrap disabled:opacity-60"
                >
                  {busy === "ai" ? "Writing..." : "Write it"}
                </button>
              </div>
            )}

            <label className="flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={form.show_email}
                onChange={(e) => change({ show_email: e.target.checked })}
              />
              Send an email
            </label>
            {form.show_email && (
              <>
                <label className="block space-y-1">
                  <span>Subject</span>
                  <input
                    className={inputClass}
                    maxLength={120}
                    value={form.subject}
                    onChange={(e) => change({ subject: e.target.value })}
                  />
                </label>
                <label className="block space-y-1">
                  <span>Message ({"{name}"} becomes the customer's name)</span>
                  <textarea
                    className={inputClass}
                    rows={8}
                    maxLength={5000}
                    value={form.body}
                    onChange={(e) => change({ body: e.target.value })}
                  />
                </label>
              </>
            )}

            <label className="flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={form.show_banner}
                onChange={(e) => change({ show_banner: e.target.checked })}
              />
              Show a banner on their home page
            </label>
            {form.show_banner && (
              <>
                <label className="block space-y-1">
                  <span>Banner text</span>
                  <input
                    className={inputClass}
                    maxLength={160}
                    value={form.banner_text}
                    onChange={(e) => change({ banner_text: e.target.value })}
                  />
                </label>
                <label className="block space-y-1">
                  <span>Show it for</span>
                  <select
                    className={inputClass}
                    value={form.banner_days}
                    onChange={(e) => change({ banner_days: Number(e.target.value) })}
                  >
                    {[1, 3, 7, 14, 30].map((days) => (
                      <option key={days} value={days}>
                        {days === 1 ? "1 day" : `${days} days`}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            <label className="block space-y-1">
              <span>Button</span>
              <select
                className={inputClass}
                value={form.link}
                onChange={(e) =>
                  change({ link: e.target.value as CampaignForm["link"], link_product_id: null })
                }
              >
                {Object.entries(buttons).map(([value, { label, explanation }]) => (
                  <option key={value} value={value}>
                    {label}: {explanation.toLowerCase()}
                  </option>
                ))}
              </select>
            </label>
            {form.link === "product" &&
              productSelect("Product for the button", form.link_product_id, (link_product_id) =>
                change({ link_product_id })
              )}
          </section>
        </div>

        <section className="bg-white rounded shadow-sm p-4 space-y-4 lg:sticky lg:top-0">
          <h2 className="font-medium text-base">Preview</h2>
          {form.show_banner && (
            <div className="bg-default-600 text-white rounded p-4 flex items-center justify-between gap-4">
              <p className="break-words min-w-0">{form.banner_text || "Banner text"}</p>
              <span className="bg-white text-default-600 py-2 px-4 rounded whitespace-nowrap">
                {buttons[form.link].label}
              </span>
            </div>
          )}
          {form.show_email && (
            <div className="border rounded p-4 space-y-4">
              <p className="text-lg font-bold break-words">{fill(form.subject) || "Subject"}</p>
              <p className="whitespace-pre-line break-words">{fill(form.body) || "Message"}</p>
              <span className="inline-block bg-default-500 text-white py-2 px-4 rounded">
                {buttons[form.link].label}
              </span>
              <p className="text-xs text-gray-500 border-t pt-3">
                An unsubscribe link is always added here.
              </p>
            </div>
          )}

          {form.show_email && (
            <form
              className="space-y-1"
              onSubmit={(e) => {
                e.preventDefault();
                run("test", async () => {
                  toast.success(await api.test(await save(), testEmail.trim()));
                });
              }}
            >
              <label htmlFor="test-email">Send a test to</label>
              <div className="flex gap-2">
                <input
                  id="test-email"
                  type="email"
                  className={inputClass}
                  placeholder="Leave empty to use your own email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                />
                <button
                  disabled={!canSave}
                  className="px-4 py-2 border border-default-700 rounded whitespace-nowrap disabled:opacity-60"
                >
                  {busy === "test" ? "Sending..." : "Send test"}
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              disabled={!canSave}
              onClick={() =>
                run("save", async () => {
                  await save();
                  toast.success("Draft saved");
                })
              }
              className="px-4 py-2 border border-default-700 rounded disabled:opacity-60"
            >
              {busy === "save" ? "Saving..." : "Save draft"}
            </button>
            {canSend && (
              <button
                disabled={!canSave || !count || !sendingEnabled}
                onClick={review}
                className="px-4 py-2 bg-default-500 text-white rounded disabled:opacity-60"
              >
                Review and send
              </button>
            )}
          </div>
          {!form.name.trim() && <p className="text-gray-500">Name the campaign to save it.</p>}
          {!canSend && <p className="text-gray-500">An admin can send this once you save it.</p>}
        </section>
      </div>

      <Modal isOpen={confirming && count !== null} onClose={() => setConfirming(false)}>
        <h2 className="text-xl font-bold mb-4">Send this campaign?</h2>
        <div className="space-y-4">
          <ul className="list-disc pl-5">
            {form.show_email && (
              <li>{count?.can_email} customers will be emailed, going by today's numbers</li>
            )}
            {form.show_banner && (
              <li>
                {count?.customers} customers will see the banner when they open their home page
              </li>
            )}
          </ul>
          <label className="flex items-center gap-2">
            <input type="radio" checked={!sendLater} onChange={() => setSendLater(false)} />
            Send now
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={sendLater} onChange={() => setSendLater(true)} />
            Send later
          </label>
          {sendLater && (
            <input
              aria-label="When to send"
              type="datetime-local"
              className={inputClass}
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          )}
          <div className="flex justify-end gap-3">
            <button onClick={() => setConfirming(false)} className="px-4 py-2">
              Cancel
            </button>
            <button
              disabled={busy !== "" || (sendLater && !time)}
              onClick={send}
              className="px-4 py-2 bg-default-500 text-white rounded disabled:opacity-60"
            >
              {busy === "send" ? "Sending..." : sendLater ? "Schedule" : "Send now"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default CampaignEditor;
