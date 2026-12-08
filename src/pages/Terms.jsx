import React from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, Download, Printer, ScrollText, ShieldCheck } from "lucide-react";
import { downloadTermsPDF } from "@/lib/termsPDF";
import TermsSection from "@/components/terms/TermsSection";
import TermsBlock from "@/components/terms/TermsBlock";
import PackageTables from "@/components/terms/PackageTables";
import { TERMS_SECTIONS, TERMS_META } from "@/components/terms/termsSections";

export default function Terms() {
  return (
    <div className="min-h-screen bg-background">
      <div className="bg-gradient-to-br from-primary via-primary to-primary/80 text-primary-foreground">
        <div className="max-w-6xl mx-auto px-5 py-10">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-primary-foreground/70 hover:text-primary-foreground mb-6">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to home
          </Link>
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <ScrollText className="w-5 h-5 text-accent" />
                <span className="text-xs uppercase tracking-widest text-primary-foreground/70 font-medium">
                  {TERMS_META.provider}
                </span>
              </div>
              <h1 className="font-display text-3xl md:text-4xl font-bold mb-1">Terms &amp; Conditions</h1>
              <p className="text-sm text-primary-foreground/70">
                {TERMS_META.product} &middot; Version {TERMS_META.version} &middot; Effective {TERMS_META.effective}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 self-start sm:self-auto">
              <Button
                onClick={() => window.print()}
                className="bg-accent text-accent-foreground hover:bg-accent/90 font-semibold"
              >
                <Printer className="w-4 h-4 mr-2" /> Print
              </Button>
              <Button
                variant="outline"
                onClick={downloadTermsPDF}
                className="border-primary-foreground/40 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground font-semibold"
              >
                <Download className="w-4 h-4 mr-2" /> Download PDF
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-5 py-8 grid lg:grid-cols-[250px_1fr] gap-8">
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Contents</p>
              <nav className="space-y-1">
                {TERMS_SECTIONS.map((s) => (
                  <a
                    key={s.id}
                    href={`#${s.id}`}
                    className="block text-xs py-1 text-foreground/75 hover:text-primary hover:font-medium transition-colors"
                  >
                    {s.title}
                  </a>
                ))}
              </nav>
            </CardContent>
          </Card>
          <div className="hidden lg:flex items-start gap-2 mt-4 px-1 text-xs text-muted-foreground">
            <ShieldCheck className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
            <p>Read together with our Privacy Policy and your policy schedule.</p>
          </div>
        </aside>

        <main className="space-y-8">
          <Card className="border-primary/20">
            <CardContent className="p-5">
              <h2 className="font-display text-base font-bold mb-2">Summary of your cover</h2>
              <p className="text-sm text-foreground/85 leading-relaxed">
                The Inkomo Cover Plan provides livestock-based funeral cover for individuals, families and
                pensioners, with optional grocery, goat and cow benefits. Premiums are payable monthly,
                benefits are delivered through your branch, and a 6-month waiting period applies to new
                members and beneficiaries. The full package details, premiums and benefit values are set
                out in section 4 below.
              </p>
            </CardContent>
          </Card>

          {TERMS_SECTIONS.map((s) => (
            <TermsSection key={s.id} id={s.id} title={s.title}>
              {s.blocks.map((b, i) => (
                <TermsBlock key={i} block={b} />
              ))}
              {s.tables && <PackageTables />}
            </TermsSection>
          ))}

          <Card className="bg-muted/50">
            <CardContent className="p-5">
              <p className="text-sm text-foreground/85 leading-relaxed">
                By continuing your membership and paying premiums you accept these Terms and Conditions,
                Version {TERMS_META.version}, effective {TERMS_META.effective}. Please also read our{" "}
                <Link to="/privacy-policy" className="text-primary font-medium underline">
                  Privacy Policy
                </Link>
                .
              </p>
            </CardContent>
          </Card>
        </main>
      </div>

      <footer className="bg-primary text-primary-foreground py-6">
        <div className="max-w-6xl mx-auto px-5 text-center">
          <p className="text-sm font-semibold">{TERMS_META.product}</p>
          <p className="text-xs text-primary-foreground/60 mt-1">
            A product of {TERMS_META.provider} &middot; Terms &amp; Conditions Version {TERMS_META.version}
          </p>
        </div>
      </footer>
    </div>
  );
}