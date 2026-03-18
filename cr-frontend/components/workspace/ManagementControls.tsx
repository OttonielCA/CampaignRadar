"use client";

import { useState, useEffect } from "react";
import type { Campaign, Account } from "@/lib/types";
import { updateCampaign, createAccount } from "@/lib/api";
import { useToast } from "@/components/ui/Toast";
import { useAppContext } from "@/context/AppContext";

const STATUSES = ["new", "in_progress", "completed", "rejected"];
const PLATFORMS = ["TikTok", "YouTube", "Instagram", "X"];

interface ManagementControlsProps {
  campaign: Campaign;
  accounts: Account[];
  onSave: () => void;
}

export default function ManagementControls({
  campaign,
  accounts,
  onSave,
}: ManagementControlsProps) {
  const { showToast } = useToast();
  const { refreshAccounts } = useAppContext();

  const [status, setStatus] = useState(campaign.internal_status);
  const [accountId, setAccountId] = useState(campaign.assigned_account_id ?? "");
  const [saving, setSaving] = useState(false);

  // New account form
  const [newNiche, setNewNiche] = useState("");
  const [newPlatform, setNewPlatform] = useState("TikTok");
  const [addingAccount, setAddingAccount] = useState(false);

  useEffect(() => {
    setStatus(campaign.internal_status);
    setAccountId(campaign.assigned_account_id ?? "");
  }, [campaign.id, campaign.internal_status, campaign.assigned_account_id]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateCampaign(campaign.id, {
        internal_status: status,
        assigned_account_id: accountId || null,
      } as Partial<Campaign>);
      showToast("Campaign updated", "success");
      onSave();
    } catch (err) {
      showToast(`Save failed: ${err}`, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleAddAccount = async () => {
    if (!newNiche.trim()) return;
    setAddingAccount(true);
    try {
      await createAccount(newNiche.trim(), newPlatform);
      showToast("Account created", "success");
      setNewNiche("");
      await refreshAccounts();
    } catch (err) {
      showToast(`Failed: ${err}`, "error");
    } finally {
      setAddingAccount(false);
    }
  };

  return (
    <div className="space-y-3">
      <h3 className="text-xs font-mono text-terminal-muted uppercase tracking-wider">
        Management
      </h3>

      <div className="flex items-center gap-3">
        <div className="flex-1">
          <label className="block text-[10px] text-terminal-muted font-mono mb-1">
            Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-2 py-1 text-xs font-mono bg-terminal-bg border border-terminal-border rounded text-gray-200 focus:outline-none focus:border-terminal-accent"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1">
          <label className="block text-[10px] text-terminal-muted font-mono mb-1">
            Account
          </label>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="w-full px-2 py-1 text-xs font-mono bg-terminal-bg border border-terminal-border rounded text-gray-200 focus:outline-none focus:border-terminal-accent"
          >
            <option value="">&mdash; none &mdash;</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.niche_name} ({a.platform})
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="mt-4 px-4 py-1 text-xs font-mono font-semibold bg-terminal-accent text-terminal-bg rounded hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {saving ? "..." : "SAVE"}
        </button>
      </div>

      {/* Add account form */}
      <div className="border-t border-terminal-border/50 pt-2">
        <label className="block text-[10px] text-terminal-muted font-mono mb-1">
          New Account
        </label>
        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Niche name"
            value={newNiche}
            onChange={(e) => setNewNiche(e.target.value)}
            className="flex-1 px-2 py-1 text-xs font-mono bg-terminal-bg border border-terminal-border rounded text-gray-200 placeholder:text-terminal-muted focus:outline-none focus:border-terminal-accent"
          />
          <select
            value={newPlatform}
            onChange={(e) => setNewPlatform(e.target.value)}
            className="px-2 py-1 text-xs font-mono bg-terminal-bg border border-terminal-border rounded text-gray-200 focus:outline-none focus:border-terminal-accent"
          >
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <button
            onClick={handleAddAccount}
            disabled={addingAccount || !newNiche.trim()}
            className="px-3 py-1 text-xs font-mono font-semibold border border-terminal-accent text-terminal-accent rounded hover:bg-terminal-accent hover:text-terminal-bg transition-colors disabled:opacity-50"
          >
            {addingAccount ? "..." : "ADD"}
          </button>
        </div>
      </div>
    </div>
  );
}
