# devkey-vault
# 🔑 DevKey Vault — Cloud CLI Credential Manager

DevKey Vault is an open-source, zero-dependency terminal dashboard built to securely synchronise, isolate, and manage development API keys using your own decentralized Supabase backend. 

With strict database Row-Level Security (RLS) and memory-wiping clipboard protection, it acts as a lightweight, secure alternative to heavy web-based dashboards.

---

## 🚀 Instant Global Execution

You can run this tool instantly on **any device** (Mac, Windows, Linux) without downloading project files permanently. Simply map your private cloud variables and execute via `npx`:

```bash
# 1. Map your private database variables
export DEVKEY_URL="https://supabase.co"
export DEVKEY_ANON_KEY="your-long-public-anon-key"

# 2. Fire up the dashboard instantly
npx @interestingcar/devkey-vault
```

Alternatively, install it permanently as a global command on your machine:
```bash
npm install -g @interestingcar/devkey-vault
devkey
```

---

## ✨ Features

* **Decentralized Backend:** The tool uses the environment variables on your laptop to link up directly to your own private Supabase storage tier. 
* **Row-Level Security Isolation:** Powered by PostgreSQL RLS policies. Even if multiple developers leverage the same cluster, users are cryptographically restricted to editing *only* their own matching rows.
* **Shoulder-Surfing Clipboard Guard:** When an API key is selected, it copies instantly to your system clipboard and triggers a background process that completely wipes it from memory after exactly **15 seconds**.

---

## 🛠️ Onboarding Architecture (Supabase Setup)

To use this tool, create a free database cluster on [Supabase](https://supabase.com) and run this initial data migration in your **SQL Editor**:

```sql
-- 1. Create the credential mapping table
create table user_secrets (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users not null,
  key_name text not null,
  secret_value text not null,
  description text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Turn on strict Row Level Security
alter table user_secrets enable row level security;

-- 3. Restrict data queries strictly to the authenticated user row owners
create policy "Users can manage their own secrets" 
on user_secrets for all 
using (auth.uid() = user_id);
```

Once the schema is migrated, toggle **Confirm Email** to **OFF** under *Authentication -> Providers -> Email* in your Supabase dashboard to enable instant terminal authentication loops.

---

## 🔒 License & Usage Restrictions

Distributed under the **Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)** license. 

You are completely free to view, share, download, and modify this source code for personal or development environments. However, **commercial use, bundling into paid items, or reselling this software for financial gain is strictly prohibited.**
