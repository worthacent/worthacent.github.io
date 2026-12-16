import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DIRECTORY_LETTERS } from "@/config/navigation";
import { DirectoryLoading } from "@/components/directory/directory-loading";
import { storesMetadata, StoresRouteContent, type SearchParams } from "../stores-route";

type Params = Promise<{ letter: string }>;

const isLetter = (value: string) => (DIRECTORY_LETTERS as readonly string[]).includes(value);

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: SearchParams }): Promise<Metadata> {
  const { letter } = await params;
  return isLetter(letter) ? storesMetadata(letter, searchParams) : { title: "Page not found" };
}

/** /stores/{letter}/ (§9, §15): "a".."z" and "0-9" (shown as "#"). Anything else is not found. */
export default function StoresLetterRoute({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DirectoryLoading />}>
      <LetterContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function LetterContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { letter } = await params;
  if (!isLetter(letter)) notFound();
  return <StoresRouteContent letter={letter} searchParams={searchParams} />;
}
