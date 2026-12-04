import { fmt } from "@/lib/format";
import { teamStandings, type GameTeam } from "@/lib/games";
import { cn } from "@/lib/utils";

/** Счёт команд (ADR-0076): по убыванию баллов; своя команда участника выделена. */
export function TeamBoard({ teams, labels, mine }: { teams: GameTeam[]; labels: { teamScores: string; team: string; members?: string }; mine?: number | null }) {
  if (teams.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{labels.teamScores}</h2>
      <ol className="divide-y divide-border border border-border bg-card">
        {teamStandings(teams).map((team, place) => (
          <li key={team.index} className={cn("flex items-center gap-3 px-4 py-2", team.index === mine && "bg-primary/10 font-semibold")}>
            <span className="w-6 font-bold">{place + 1}</span>
            <span className="flex-1">{fmt(labels.team, { n: String(team.index + 1) })}</span>
            {labels.members ? <span className="text-sm text-muted-foreground">{fmt(labels.members, { n: String(team.members) })}</span> : null}
            <span className="font-mono">{team.score}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
