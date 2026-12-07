import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { ActivityChart } from "@/components/ds/ActivityChart";
import { PipelineBar } from "@/components/ds/PipelineBar";

afterEach(cleanup);

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
};

describe("ActivityChart", () => {
  it("distinguishes 'never applied' from 'nothing recently'", () => {
    // This was a real contradiction on the dashboard: the stat strip
    // read "4 applications sent" while the chart below told the student
    // activity would appear "once you start applying".
    render(
      <ActivityChart
        title="Application activity"
        noun="application"
        events={[{ date: daysAgo(200) }, { date: daysAgo(180) }]}
        emptyMessage="Activity appears here once you start applying to roles."
        staleMessage="Your applications are all older than 12 weeks."
      />,
    );

    expect(screen.getByText("Nothing in the last 12 weeks")).toBeTruthy();
    expect(screen.getByText(/all older than 12 weeks/)).toBeTruthy();
    expect(screen.queryByText(/once you start applying/)).toBeNull();
  });

  it("uses the never-applied wording when there is genuinely nothing", () => {
    render(
      <ActivityChart
        title="Application activity"
        noun="application"
        events={[]}
        emptyMessage="Activity appears here once you start applying to roles."
        staleMessage="Your applications are all older than 12 weeks."
      />,
    );

    expect(screen.getByText("Nothing to show yet")).toBeTruthy();
    expect(screen.getByText(/once you start applying/)).toBeTruthy();
  });

  it("counts only what falls inside the window", () => {
    // The caller cannot state a total that disagrees with the chart,
    // because the chart writes the count line itself.
    render(
      <ActivityChart
        title="Application activity"
        noun="application"
        events={[{ date: daysAgo(3) }, { date: daysAgo(10) }, { date: daysAgo(300) }]}
        emptyMessage="none"
      />,
    );

    expect(screen.getByText("2 applications in the last 12 weeks")).toBeTruthy();
  });

  it("ignores dates it cannot parse rather than counting them as zero", () => {
    render(
      <ActivityChart
        title="Application activity"
        noun="application"
        events={[{ date: "not a date" }, { date: daysAgo(2) }]}
        emptyMessage="none"
      />,
    );

    expect(screen.getByText("1 application in the last 12 weeks")).toBeTruthy();
  });
});

describe("PipelineBar", () => {
  it("accounts for every applicant, rejections included", () => {
    // The previous pipeline tracked four stages and dropped rejections,
    // so the segments never summed to the applicant total.
    render(
      <PipelineBar
        statuses={["applied", "applied", "reviewing", "shortlisted", "hired", "rejected"]}
      />,
    );

    expect(screen.getByText("6 total")).toBeTruthy();
    expect(screen.getByText("Rejected")).toBeTruthy();
  });

  it("files an unrecognised status under Other rather than discarding it", () => {
    render(<PipelineBar statuses={["applied", "escalated-to-panel"]} />);

    expect(screen.getByText("2 total")).toBeTruthy();
    expect(screen.getByText("Other")).toBeTruthy();
  });

  it("says so plainly when there are no applicants", () => {
    render(<PipelineBar statuses={[]} />);
    expect(screen.getByText(/no applicants yet/i)).toBeTruthy();
  });
});
