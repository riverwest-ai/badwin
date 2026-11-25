"use client";

import { Match, Member } from "@/lib/types";
import { DEFAULT_MY_NAME } from "@/lib/current-member";
import MatchForm from "@/components/MatchForm";

export default function EditMatchForm({
  match,
  members,
  initialMyName = DEFAULT_MY_NAME,
}: {
  match: Match;
  members: Member[];
  initialMyName?: string;
}) {
  return (
    <MatchForm
      mode="edit"
      match={match}
      members={members}
      initialMyName={initialMyName}
    />
  );
}
