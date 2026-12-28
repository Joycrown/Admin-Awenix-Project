import { naira, Results } from "../utils/campaigns";

function CampaignResults({ results }: { results: Results }) {
  const numbers = [
    { label: "Emailed", value: results.emailed },
    { label: "Reached", value: results.reached, hint: "Emailed or saw the banner" },
    { label: "Clicked", value: results.clicked },
    { label: "Ordered", value: results.orders, hint: "Orders within 7 days of the message" },
    { label: "Order value", value: naira(results.revenue), hint: "Total of those orders" },
  ];
  const notes = [
    results.waiting > 0 && `${results.waiting} waiting to send`,
    results.skipped_no_consent > 0 && `${results.skipped_no_consent} haven't agreed to emails`,
    results.skipped_limit > 0 && `${results.skipped_limit} already emailed that week`,
    results.failed > 0 && `${results.failed} failed`,
  ].filter(Boolean);

  return (
    <div className="space-y-2">
      <dl className="flex flex-wrap gap-x-8 gap-y-2">
        {numbers.map(({ label, value, hint }) => (
          <div key={label} title={hint}>
            <dt className="text-xs text-gray-500">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {notes.length > 0 && <p className="text-xs text-gray-500">{notes.join(" · ")}</p>}
    </div>
  );
}

export default CampaignResults;
