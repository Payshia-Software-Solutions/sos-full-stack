"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { getPharmacyCases, type PharmacyCase } from "@/lib/digital-pharmacy";
import { TEXT, inLanguage, type Language } from "@/lib/digital-pharmacy-text";
import { LanguageButton, PharmacyGame } from "@/components/digital-pharmacy/PharmacyGame";

const LANGUAGE_KEY = "digital_pharmacy_language";

export default function DigitalPharmacyPage() {
  const { user } = useAuth();
  const student = user?.username;
  const [playing, setPlaying] = useState<PharmacyCase | null>(null);
  const [language, setLanguage] = useState<Language>("si");
  const t = TEXT[language];
  useEffect(() => { if (localStorage.getItem(LANGUAGE_KEY) === "en") setLanguage("en"); }, []);
  const switchLanguage = () => {
    const next = language === "si" ? "en" : "si";
    localStorage.setItem(LANGUAGE_KEY, next);
    setLanguage(next);
  };
  const { data: cases, isLoading, error, refetch } = useQuery({
    queryKey: ["digitalPharmacyCases", student],
    queryFn: () => getPharmacyCases(student!),
    enabled: !!student,
  });

  return (
    <div lang={language} className="space-y-6 p-4 pb-20 md:p-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-headline text-3xl font-semibold">{t.title}</h1>
          <p className="text-muted-foreground">{t.intro}</p>
        </div>
        <LanguageButton language={language} onLanguage={switchLanguage} className="shrink-0 border" />
      </header>

      {isLoading && <Skeleton className="h-40 w-full max-w-md" />}
      {error && <div className="space-y-3"><p className="text-destructive">{error.message}</p><Button variant="outline" onClick={() => refetch()}>{t.tryAgain}</Button></div>}
      {cases?.length === 0 && <p className="text-muted-foreground">{t.noPatients}</p>}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cases?.map((patient) => (
          <Card key={patient.id}>
            <CardContent className="flex h-full flex-col gap-3 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{inLanguage(language, patient.patient_name, patient.patient_name_si)}</h2>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">{t.years(patient.age)} <Clock className="ml-1 h-3.5 w-3.5" /> {t.minutes(patient.minutes)}</p>
                </div>
                {patient.best_score !== null && <p className="text-right text-sm text-muted-foreground">{t.bestScore}<br /><b className="text-lg text-foreground">{patient.best_score}</b></p>}
              </div>
              <p className="flex-1 text-sm">{inLanguage(language, patient.greeting, patient.greeting_si)}</p>
              <Button className="h-11" onClick={() => setPlaying(patient)}>{patient.best_score === null ? t.serve : t.serveAgain}<ArrowRight className="ml-2 h-4 w-4" /></Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* On the body, so that no part of the dashboard can cover the game or cut it off */}
      {playing && student && createPortal(<PharmacyGame patient={playing} student={student} language={language} onLanguage={switchLanguage} onLeave={() => setPlaying(null)} />, document.body)}
    </div>
  );
}
