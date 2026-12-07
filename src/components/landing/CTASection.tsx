import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

export function CTASection() {
  return (
    <section className="py-24 bg-surface border-t border-hairline relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute inset-0 bg-gradient-to-br from-portal-tint to-transparent opacity-50" />
      <div className="container mx-auto px-4 text-center relative z-10">
        <div className="bg-ink h-1 w-24 mx-auto mb-8" />
        <h2 className="text-4xl md:text-6xl font-semibold text-ink tracking-tight mb-6">
          Ready to Transform Your{" "}
          <br className="hidden md:block" />
          Hiring Process?
        </h2>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto mb-10">
          Join thousands of companies and candidates using AI-powered skill matching
          to find the perfect fit.
        </p>
        <div className="flex flex-wrap justify-center gap-4">
          <Link to="/register">
            <Button size="xl" className="bg-ink text-surface font-semibold hover:brightness-110 gap-2 shadow-[0_4px_20px_-5px_rgba(0,216,255,0.4)] tracking-widest uppercase">
              Analyze my profile <ArrowRight className="h-5 w-5" />
            </Button>
          </Link>
          <Button size="xl" variant="heroOutline" className="border-ink text-portal-text hover:bg-portal-tint">
            Schedule Demo
          </Button>
        </div>
      </div>
    </section>
  );
}
