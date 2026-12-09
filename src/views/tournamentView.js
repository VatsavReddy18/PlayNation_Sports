function publicDivision(division) {
  const { tournamentId, createdAt, ...visible } = division;
  return visible;
}

export function tournamentView(tournament) {
  if (!tournament) return null;
  const { organizerId, createdAt, updatedAt, ...visible } = tournament;
  return { ...visible, divisions: (tournament.divisions || []).map(publicDivision) };
}

export function tournamentListView(result) {
  return { tournaments: result.tournaments.map(tournamentView), pagination: result.pagination };
}

export const tournamentCreatedView = tournament => ({ message: 'Tournament draft created.', tournament: tournamentView(tournament) });
export const tournamentUpdatedView = tournament => ({ message: 'Tournament updated.', tournament: tournamentView(tournament) });
export const tournamentPublishedView = tournament => ({ message: 'Tournament published.', tournament: tournamentView(tournament) });
export const tournamentCancelledView = tournament => ({ message: 'Tournament cancelled.', tournament: tournamentView(tournament) });
export const divisionsView = divisions => ({ divisions: divisions.map(publicDivision) });
export const staffView = staff => ({ staff: staff.map(({ role, name, email }) => ({ role, name, email })) });
