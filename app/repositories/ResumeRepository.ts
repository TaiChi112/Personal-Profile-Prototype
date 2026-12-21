import { redis } from '../lib/redis';
import { getTracer } from '../lib/telemetry';

const tracer = getTracer('ResumeRepository');

export interface ResumeRepositoryData {
  name: string;
  title: string;
  bio: string;
  skills: string[];
  experience: Array<{
    company: string;
    position: string;
    duration: string;
  }>;
}

export class ResumeRepository {
  public async updateResumeData(payload: ResumeRepositoryData): Promise<void> {
    return tracer.startActiveSpan('updateResumeData', async (span) => {
      try {
        const cacheKey = 'resume_data';
        await redis.set(cacheKey, JSON.stringify(payload));
      } catch (error) {
        console.error('Error updating resume data:', error);
        throw error;
      } finally {
        span.end();
      }
    });
  }

  public async getResumeData(): Promise<ResumeRepositoryData> {
    return tracer.startActiveSpan('getResumeData', async (span) => {
      try {
        const cacheKey = 'resume_data';
        const cachedData = await redis.get(cacheKey);

        if (cachedData) {
          return JSON.parse(cachedData) as ResumeRepositoryData;
        }

        const mockData: ResumeRepositoryData = {
          name: 'Jane Doe',
          title: 'Software Engineer',
          bio: 'Passionate software developer with experience in building scalable web applications.',
          skills: ['TypeScript', 'Node.js', 'React', 'Redis'],
          experience: [
            {
              company: 'Tech Solutions Inc.',
              position: 'Senior Developer',
              duration: '2021 - Present',
            },
            {
              company: 'WebDev Agency',
              position: 'Web Developer',
              duration: '2018 - 2021',
            }
          ],
        };

        await redis.set(cacheKey, JSON.stringify(mockData));

        return mockData;
      } catch (error) {
        console.error('Error fetching resume data:', error);
        throw error;
      } finally {
        span.end();
      }
    });
  }
}
