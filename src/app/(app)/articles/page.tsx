import { RssPublishingQueue } from "@/components/publishing/rss-publishing-queue";

export default function ArticlesPage() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
      <RssPublishingQueue />
    </div>
  );
}
