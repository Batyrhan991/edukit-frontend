import { Suspense } from "react";
import { LoadingPanel, StatePanel } from "@/components/state-panel";
import { CharacterEditor } from "@/components/student/character-editor";
import { StudentCabinet } from "@/components/student/student-cabinet";
import { getDictionary } from "@/i18n/dictionaries";
import { getMyCharacter } from "@/lib/api/server";

/** Кабинет ученика, вкладка «Персонаж» (ADR-0097). Цены, монеты и владение вещами считает сервер. */
export default async function StudentCharacterPage() {
  const { t } = await getDictionary();
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingPanel label={t.states.loading} />}>
        <StudentCabinet tab="character">
          <MyCharacter />
        </StudentCabinet>
      </Suspense>
    </div>
  );
}

async function MyCharacter() {
  const [{ t }, character] = await Promise.all([getDictionary(), getMyCharacter()]);
  if (!character.ok) return <StatePanel variant="error" title={character.reason === "disabled" ? t.auth.errors.moduleDisabled : t.auth.errors.unavailable} />;
  return <CharacterEditor t={t.student.character} initial={character.data} />;
}
