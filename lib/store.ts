import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { BOXES, type Box, type Task } from "./types";

export interface TaskStore {
  load(): Promise<Task[]>;
  save(tasks: Task[]): Promise<void>;
  remove(ids: string[]): Promise<void>;
}

const KEY = "ippo.tasks.v1";

/** Keeps tasks in this browser. Used until Supabase is configured. */
function browserStore(): TaskStore {
  const read = (): Task[] => {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? (list as Task[]).filter((t) => t?.id && BOXES.includes(t.box)) : [];
  };
  const write = (tasks: Task[]) => localStorage.setItem(KEY, JSON.stringify(tasks));

  return {
    async load() {
      return read();
    },
    async save(tasks) {
      const ids = new Set(tasks.map((t) => t.id));
      write([...read().filter((t) => !ids.has(t.id)), ...tasks]);
    },
    async remove(ids) {
      write(read().filter((t) => !ids.includes(t.id)));
    },
  };
}

type Row = {
  id: string;
  title: string;
  box: Box;
  due_on: string | null;
  slip_count: number;
  put_off_on: string | null;
  created_at: string;
  done_at: string | null;
};

const COLUMNS = "id,title,box,due_on,slip_count,put_off_on,created_at,done_at";

/** Keeps tasks in Supabase under an anonymous account, so nobody has to sign up first. */
function supabaseStore(db: SupabaseClient): TaskStore {
  let session: Promise<void> | null = null;
  const signIn = () =>
    (session ??= (async () => {
      const { data } = await db.auth.getSession();
      if (data.session) return;
      const { error } = await db.auth.signInAnonymously();
      if (error) {
        session = null;
        throw error;
      }
    })());

  return {
    async load() {
      await signIn();
      const { data, error } = await db.from("tasks").select(COLUMNS).returns<Row[]>();
      if (error) throw error;
      return data.map((r) => ({
        id: r.id,
        title: r.title,
        box: r.box,
        dueOn: r.due_on,
        slipCount: r.slip_count,
        putOffOn: r.put_off_on,
        createdAt: r.created_at,
        doneAt: r.done_at,
      }));
    },
    async save(tasks) {
      await signIn();
      const rows: Row[] = tasks.map((t) => ({
        id: t.id,
        title: t.title,
        box: t.box,
        due_on: t.dueOn,
        slip_count: t.slipCount,
        put_off_on: t.putOffOn,
        created_at: t.createdAt,
        done_at: t.doneAt,
      }));
      const { error } = await db.from("tasks").upsert(rows);
      if (error) throw error;
    },
    async remove(ids) {
      await signIn();
      const { error } = await db.from("tasks").delete().in("id", ids);
      if (error) throw error;
    },
  };
}

export function openStore(): TaskStore {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? supabaseStore(createClient(url, key)) : browserStore();
}
