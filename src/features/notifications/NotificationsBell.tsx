import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/Sheet';
import type { Database } from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';

type NotificationRow = Database['public']['Tables']['notifications']['Row'];

export function NotificationsBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: items = [] } = useQuery<NotificationRow[]>({
    queryKey: ['notifications', user?.id],
    enabled: Boolean(user),
    staleTime: 30_000,
    queryFn: async () => {
      if (!user) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      return data ?? [];
    },
  });

  const unreadCount = items.filter((n) => n.read_at === null).length;

  const markReadMutation = useMutation({
    mutationFn: async (id: string) => {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });
    },
    onError: () => {
      toast.error('Could not update notification status.');
    },
  });

  const markAllMutation = useMutation({
    mutationFn: async () => {
      if (!user) return;
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .is('read_at', null);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });
    },
    onError: () => {
      toast.error('Could not mark notifications as read.');
    },
  });

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
          className="relative h-9 w-9 min-h-9 min-w-9 sm:h-11 sm:w-11"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="tabular-nums absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-primary)] px-1 text-[10px] font-bold text-[var(--accent-primary-fg)]">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Button>
      </SheetTrigger>

      <SheetContent side="right">
        <div className="flex items-start justify-between gap-2 pr-8">
          <div>
            <SheetTitle className="text-base font-semibold">Notifications</SheetTitle>
            <SheetDescription className="text-xs text-[var(--text-secondary)]">
              Supervisor approvals, correction updates, and reminders.
            </SheetDescription>
          </div>
          {unreadCount > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void markAllMutation.mutateAsync()}
              disabled={markAllMutation.isPending}
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark all read
            </Button>
          )}
        </div>

        <div className="mt-5 space-y-2">
          {items.length === 0 ? (
            <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-10 text-center">
              <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                <Bell className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                You&apos;re all caught up
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Supervisor approvals, correction responses, and reminders appear here.
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {items.map((n) => {
                const unread = n.read_at === null;
                const createdLabel = new Intl.DateTimeFormat('en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                }).format(new Date(n.created_at));
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (unread) void markReadMutation.mutateAsync(n.id);
                        if (n.action_url && n.action_url.startsWith('/')) {
                          setOpen(false);
                          navigate(n.action_url);
                        }
                      }}
                      className={`pressable w-full rounded-[12px] border p-3.5 text-left text-xs transition-colors ${
                        unread
                          ? 'border-[var(--accent-primary)]/40 bg-[var(--status-self-bg)]/35'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover-surface'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--text-primary)]">{n.title}</span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="tabular-nums text-[10px] text-[var(--text-muted)]">
                            {createdLabel}
                          </span>
                          {unread && (
                            <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
                          )}
                        </div>
                      </div>
                      {n.body && (
                        <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">{n.body}</p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
