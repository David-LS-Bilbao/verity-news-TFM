export interface ExternalFeed {
  items: Array<{ title?: string; link?: string; pubDate?: string; isoDate?: string }>;
}
export interface IExternalFeedReader {
  read(url: string): Promise<ExternalFeed>;
}
