import axios from "axios";

const endpoint = `${import.meta.env.VITE_AWENIX_BACKEND_URL}/campaigns`;

export type Audience = "everyone" | "never_ordered" | "lapsed" | "top" | "bought" | "milling";
export type Trigger = "welcome" | "unfinished" | "reorder";

export interface AudienceChoice {
  audience: Audience;
  number: number | null;
  product_id: number | null;
}

export interface CampaignForm extends AudienceChoice {
  name: string;
  subject: string;
  body: string;
  link: "shop" | "product" | "reorder";
  link_product_id: number | null;
  show_email: boolean;
  show_banner: boolean;
  banner_text: string;
  banner_days: number;
}

export interface Results {
  waiting: number;
  emailed: number;
  reached: number;
  clicked: number;
  skipped_no_consent: number;
  skipped_limit: number;
  failed: number;
  orders: number;
  revenue: number;
}

export interface Campaign extends CampaignForm {
  id: number;
  status: "draft" | "scheduled" | "sending" | "sent" | "stopped";
  scheduled_at: string | null;
  started_at: string | null;
  banner_until: string | null;
  results: Results;
}

export interface AutomationForm {
  on: boolean;
  number: number;
  subject: string;
  body: string;
}

export interface Automation extends AutomationForm {
  trigger: Trigger;
  due_now: number;
  results: Results;
}

export interface CampaignList {
  can_send: boolean;
  sending_enabled: boolean;
  ai_enabled: boolean;
  campaigns: Campaign[];
  automations: Automation[];
}

export interface AudienceCount {
  customers: number;
  can_email: number;
  not_agreed: number;
  emailed_recently: number;
}

export interface ProductOption {
  id: number;
  name: string;
  removed: boolean;
}

export const audiences: Record<Audience, string> = {
  everyone: "All customers",
  never_ordered: "Signed up but never ordered",
  lapsed: "Haven't ordered recently",
  top: "Top customers by spending",
  bought: "Bought a certain product",
  milling: "Used the milling service",
};

export const buttons: Record<CampaignForm["link"], { label: string; explanation: string }> = {
  shop: { label: "Shop now", explanation: "Opens the product list" },
  product: { label: "Add to cart", explanation: "Puts a product in the cart" },
  reorder: { label: "Order again", explanation: "Puts their last order in the cart" },
};

export const emptyCampaign: CampaignForm = {
  name: "",
  audience: "everyone",
  number: null,
  product_id: null,
  subject: "",
  body: "",
  link: "shop",
  link_product_id: null,
  show_email: true,
  show_banner: false,
  banner_text: "",
  banner_days: 7,
};

// Square brackets mark what staff need to fill in
export const templates: Record<string, Pick<CampaignForm, "subject" | "body" | "banner_text">> = {
  "Price change": {
    subject: "New price for [product]",
    body: "Hi {name},\n\n[Product] is now ₦[price] per [kg or bag].\n\nUse the button below to order.",
    banner_text: "[Product] is now ₦[price] per [kg or bag].",
  },
  "New product": {
    subject: "Now at Awenix: [product]",
    body: "Hi {name},\n\nYou can now buy [product] from us.\n\n[Say what it is good for.]",
    banner_text: "New at Awenix: [product].",
  },
  "We miss you": {
    subject: "It's been a while, {name}",
    body: "Hi {name},\n\nWe haven't seen an order from you in a while.\n\nIf you need feed or milling, we're ready to help.",
    banner_text: "Good to see you again. Need feed or milling?",
  },
  "Holiday greeting": {
    subject: "Happy [holiday] from Awenix",
    body: "Hi {name},\n\nHappy [holiday] to you and your family.\n\nThank you for choosing Awenix.",
    banner_text: "Happy [holiday] from all of us at Awenix.",
  },
  "Shop notice": {
    subject: "Awenix opening times",
    body: "Hi {name},\n\nWe will be closed on [date] and open again on [date].\n\nPlease order before then if you need feed.",
    banner_text: "We will be closed on [date] and open again on [date].",
  },
};

/** Something like "[price]" left over from a template. */
export const findBlank = (form: CampaignForm) => {
  const text = [
    form.show_email ? `${form.subject} ${form.body}` : "",
    form.show_banner ? form.banner_text : "",
  ].join(" ");
  return text.match(/\[[^\]]+\]/)?.[0];
};

export const naira = (amount: number) =>
  `₦${amount.toLocaleString("en-gb", { maximumFractionDigits: 2 })}`;

export const formatTime = (time: string) =>
  new Date(time).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });

export const errorMessage = (error: unknown) => {
  const detail = axios.isAxiosError(error) && error.response?.data?.detail;
  return typeof detail === "string" ? detail : "Something went wrong. Please try again.";
};

export const campaignApi = (accessToken: string) => {
  const signed = { headers: { Authorization: `Bearer ${accessToken}` } };
  return {
    list: async () => (await axios.get<CampaignList>(endpoint, signed)).data,
    products: async () =>
      (
        await axios.get<ProductOption[]>(
          `${import.meta.env.VITE_AWENIX_BACKEND_URL}/products?search=`,
          signed
        )
      ).data,
    count: async (choice: AudienceChoice) =>
      (await axios.post<AudienceCount>(`${endpoint}/audience`, choice, signed)).data,
    write: async (note: string) =>
      (
        await axios.post<Pick<CampaignForm, "subject" | "body" | "banner_text">>(
          `${endpoint}/ai-draft`,
          { note },
          signed
        )
      ).data,
    save: async (form: CampaignForm, id?: number) =>
      (id
        ? await axios.put<Campaign>(`${endpoint}/${id}`, form, signed)
        : await axios.post<Campaign>(endpoint, form, signed)
      ).data,
    remove: (id: number) => axios.delete(`${endpoint}/${id}`, signed),
    test: async (id: number, email: string) =>
      (await axios.post<{ message: string }>(`${endpoint}/${id}/test`, { email: email || null }, signed)).data
        .message,
    send: (id: number, scheduledAt?: string) =>
      axios.post(`${endpoint}/${id}/send`, { scheduled_at: scheduledAt ?? null }, signed),
    stop: (id: number) => axios.post(`${endpoint}/${id}/stop`, null, signed),
    saveAutomation: (trigger: Trigger, form: AutomationForm) =>
      axios.put(`${endpoint}/automations/${trigger}`, form, signed),
  };
};
