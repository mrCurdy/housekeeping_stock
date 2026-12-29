import { useSearchParams } from 'react-router';
import { TopicSheet } from './TopicSheet';

/**
 * Mounted once in the app shell: shows the topic sheet while the URL has `?topic=<id>`, on any
 * page. Renders nothing otherwise, so the guides data loads only when a sheet opens.
 */
export function TopicSheetHost() {
  const [params] = useSearchParams();
  const topicId = params.get('topic');
  if (!topicId) return null;
  return <TopicSheet topicId={topicId} />;
}
