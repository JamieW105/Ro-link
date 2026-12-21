import {
  Routes,
  type APIGuildMember,
  type APIRole,
} from 'discord-api-types/v10';
import { createDiscordBotRest } from '@/lib/discordBotRest';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { requireDashboardAccess } from '@/lib/serverDashboardAccess';
import { canViewStaffShifts } from '@/lib/staffShifts';

export async function GET(req: Request) {
  const serverId = new URL(req.url).searchParams.get('serverId') || '';
  const access = await requireDashboardAccess(serverId, canViewStaffShifts);
  if ('error' in access) return access.error;
  const rest = createDiscordBotRest();
  if (!rest)
    return Response.json(
      { error: 'Discord directory unavailable.' },
      { status: 503 },
    );
  const db = getSupabaseAdmin();
  const [roles, active] = await Promise.all([
    db
      .from('dashboard_roles')
      .select('discord_role_id')
      .eq('server_id', serverId),
    db
      .from('staff_shifts')
      .select('discord_id')
      .eq('server_id', serverId)
      .is('ended_at', null),
  ]);
  if (roles.error || active.error)
    return Response.json(
      { error: 'Staff directory unavailable.' },
      { status: 503 },
    );
  const configured = new Set<string>(
    roles.data.map((r: { discord_role_id: string }) => r.discord_role_id),
  );
  const working = new Set<string>(
    active.data.map((r: { discord_id: string }) => r.discord_id),
  );
  if (!configured.size) return Response.json([]);
  try {
    const guildRoles = (await rest.get(
      Routes.guildRoles(serverId),
    )) as APIRole[];
    const directory: {
      username: string;
      discord_id: string;
      roles: string;
      active: boolean;
    }[] = [];
    let after = '0';
    // Bound each lookup on large guilds. Do not expose the rest of the Discord roster.
    for (let page = 0; page < 10 && directory.length < 200; page++) {
      const members = (await rest.get(Routes.guildMembers(serverId), {
        query: new URLSearchParams({ limit: '1000', after }),
      })) as APIGuildMember[];
      for (const member of members) {
        if (!member.user || member.user.bot) continue;
        const names = guildRoles
          .filter((r) => configured.has(r.id) && member.roles.includes(r.id))
          .sort((a, b) => b.position - a.position)
          .map((r) => r.name);
        if (names.length)
          directory.push({
            username:
              member.nick || member.user.global_name || member.user.username,
            discord_id: member.user.id,
            roles: names.join(', '),
            active: working.has(member.user.id),
          });
      }
      const last = members.at(-1)?.user?.id;
      if (!last || last === after || members.length < 1000) break;
      after = last;
    }
    return Response.json(directory.slice(0, 200));
  } catch {
    return Response.json(
      {
        error:
          'Discord member list unavailable. Check the bot’s Server Members intent.',
      },
      { status: 503 },
    );
  }
}
