export type Plea = {
  id: number; state: string; question: string; body: string; status: "pending" | "approved" | "deported" | "removed";
  yes: number; no: number; bots: number; gold: boolean; retried: boolean; created_at: string; decided_at: string | null;
};
export type Vote = { id: number; kind: "player" | "bot" | "card"; yes: boolean; stamp: number; voided: boolean; from: string | null };
export type PleaFile = Plea & { votes: Vote[]; need: number };
export type Player = { home_state: string | null; tokens: number; duty: number; sifarish: boolean; chai: boolean; mummy: boolean; yes_given: number; no_given: number };
export type Me = { player: Player; stamps: Record<string, { gold: boolean; at: string }>; lost: Record<string, number>; side: string | null; files: Plea[] };
export type WireEvent = { id: number; kind: "filed" | "close" | "approved" | "deported"; state: string; from: string | null; yes: number; no: number; bots: number; body: string | null; at: string };
export type World = {
  need: number; events: WireEvent[];
  states: Record<string, { yes: number; no: number }>;
  news: { state: string; from: string | null; status: "approved" | "deported"; yes: number; no: number }[];
  rivalry: Record<string, number>; waiting: number;
};
export type QueueFile = { id: number; state: string; question: string; body: string; from_state: string | null; practice?: boolean };
export type Card = "sifarish" | "chai" | "mummy";
