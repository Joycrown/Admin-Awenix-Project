import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import AutomationCard from "../components/automationCard";
import CampaignEditor from "../components/campaignEditor";
import CampaignResults from "../components/campaignResults";
import {
  audiences,
  Campaign,
  campaignApi,
  CampaignForm,
  CampaignList,
  emptyCampaign,
  errorMessage,
  formatTime,
} from "../utils/campaigns";
import { useAuthContext } from "../utils/authContext";

const statusText = ({ status, scheduled_at, started_at }: Campaign) => {
  if (status === "scheduled" && scheduled_at) return `Scheduled for ${formatTime(scheduled_at)}`;
  if (status === "sending") return "Sending";
  if (status === "sent" && started_at) return `Sent ${formatTime(started_at)}`;
  if (status === "stopped") return "Stopped";
  return "Draft";
};

const toForm = (campaign: Campaign) =>
  Object.fromEntries(
    Object.keys(emptyCampaign).map((key) => [key, campaign[key as keyof CampaignForm]])
  ) as unknown as CampaignForm;

function Campaigns() {
  const { user } = useAuthContext();
  const api = useMemo(() => campaignApi(user.accessToken), [user.accessToken]);
  const [data, setData] = useState<CampaignList | null>(null);
  const [problem, setProblem] = useState("");
  const [editing, setEditing] = useState<{ form: CampaignForm; id?: number } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api.list());
      setProblem("");
    } catch (error) {
      setProblem(errorMessage(error));
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  // Follow campaigns that are on their way
  const active = data?.campaigns.some(({ status }) => status === "scheduled" || status === "sending");
  useEffect(() => {
    if (!active || editing) return;
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [active, editing, load]);

  const act = async (id: number, action: () => Promise<unknown>, done: string) => {
    setBusyId(id);
    try {
      await action();
      toast.success(done);
    } catch (error) {
      toast.error(errorMessage(error));
    }
    await load();
    setBusyId(null);
  };

  if (!data) {
    return (
      <div className="text-center py-8 text-sm space-y-4">
        <p>{problem || "Loading..."}</p>
        {problem && (
          <button onClick={load} className="underline">
            Try again
          </button>
        )}
      </div>
    );
  }

  if (editing) {
    return (
      <CampaignEditor
        initial={editing.form}
        id={editing.id}
        canSend={data.can_send}
        sendingEnabled={data.sending_enabled}
        aiEnabled={data.ai_enabled}
        onClose={() => {
          setEditing(null);
          load();
        }}
      />
    );
  }

  const buttonClass = "px-3 py-2 border border-default-700 rounded disabled:opacity-60";

  return (
    <div className="space-y-8 text-sm">
      <div className="flex justify-between items-center gap-4">
        <h1 className="text-2xl font-bold">Campaigns</h1>
        <button
          onClick={() => setEditing({ form: emptyCampaign })}
          className="px-4 py-2 text-white bg-default-500 rounded"
        >
          New campaign
        </button>
      </div>

      {!data.sending_enabled && (
        <p role="alert" className="bg-orange-100 text-orange-900 rounded p-4">
          Sending is switched off on the server. You can write drafts and send yourself tests, but
          nothing goes to customers until CAMPAIGNS_ENABLED is set to true.
        </p>
      )}
      {problem && <p role="alert">{problem}</p>}

      <section className="space-y-3">
        {data.campaigns.length === 0 && (
          <p className="bg-white rounded shadow-sm p-6 text-center text-gray-500">
            No campaigns yet
          </p>
        )}
        {data.campaigns.map((campaign) => {
          const { id, name, status, audience, show_email, show_banner, banner_until } = campaign;
          const bannerShowing = banner_until !== null && new Date(banner_until) > new Date();
          const busy = busyId === id;
          return (
            <article key={id} className="bg-white rounded shadow-sm p-4 space-y-4">
              <div className="flex flex-wrap justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-medium text-base break-words">{name}</h2>
                  <p className="text-gray-500">
                    {audiences[audience]} ·{" "}
                    {[show_email && "Email", show_banner && "Banner"].filter(Boolean).join(" and ")}
                  </p>
                </div>
                <p className="font-medium">{statusText(campaign)}</p>
              </div>

              {!["draft", "scheduled"].includes(status) && (
                <CampaignResults results={campaign.results} />
              )}

              <div className="flex flex-wrap gap-3">
                {status === "draft" && (
                  <>
                    <button
                      onClick={() => setEditing({ form: toForm(campaign), id })}
                      className={buttonClass}
                    >
                      Edit
                    </button>
                    <button
                      disabled={busy}
                      onClick={() =>
                        window.confirm(`Delete "${name}"?`) &&
                        act(id, () => api.remove(id), "Draft deleted")
                      }
                      className={`${buttonClass} text-default-400`}
                    >
                      Delete
                    </button>
                  </>
                )}
                {status !== "draft" && (
                  <button
                    onClick={() =>
                      setEditing({
                        form: { ...toForm(campaign), name: `${name} (copy)`.slice(0, 80) },
                      })
                    }
                    className={buttonClass}
                  >
                    Copy
                  </button>
                )}
                {data.can_send && status === "scheduled" && (
                  <button
                    disabled={busy}
                    onClick={() => act(id, () => api.stop(id), "Moved back to drafts")}
                    className={buttonClass}
                  >
                    Cancel sending
                  </button>
                )}
                {data.can_send && status === "sending" && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      window.confirm("Stop sending? Emails already sent can't be taken back.") &&
                      act(id, () => api.stop(id), "Campaign stopped")
                    }
                    className={buttonClass}
                  >
                    Stop
                  </button>
                )}
                {data.can_send && status === "sent" && bannerShowing && (
                  <button
                    disabled={busy}
                    onClick={() => act(id, () => api.stop(id), "Banner removed")}
                    className={buttonClass}
                  >
                    Remove banner
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-bold">Automatic messages</h2>
          <p className="text-gray-500">
            Emails that send themselves between 8am and 7pm. No customer gets more than one
            marketing email a week.
          </p>
        </div>
        <div className="grid lg:grid-cols-3 gap-4 items-start">
          {data.automations.map((automation) => (
            <AutomationCard
              key={automation.trigger}
              automation={automation}
              canEdit={data.can_send}
              onSave={async (form) => {
                await api.saveAutomation(automation.trigger, form);
                await load();
              }}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

export default Campaigns;
