import { MOCK_PROJECTS } from '../../data/content';
import { adaptProjectToUnified } from './ContentTreeSetup';
import { ProjectTemplateRegistry } from '../../models/template/ProjectTemplateRegistry';

const projectTemplateRegistry = new ProjectTemplateRegistry();
// projectTemplateRegistry.register('E-Commerce App', adaptProjectToUnified(MOCK_PROJECTS[0]));
// projectTemplateRegistry.register('AI Chat System', adaptProjectToUnified(MOCK_PROJECTS[3]));
projectTemplateRegistry.register('Personal Data Center', adaptProjectToUnified(MOCK_PROJECTS[0]));
projectTemplateRegistry.register('PR Gatekeeper SaaS', adaptProjectToUnified(MOCK_PROJECTS[1]));
projectTemplateRegistry.register('RawinLab Enterprise Suite', adaptProjectToUnified(MOCK_PROJECTS[2]));
projectTemplateRegistry.register('SME Ops MCP', adaptProjectToUnified(MOCK_PROJECTS[3]));
projectTemplateRegistry.register('PingToMe', adaptProjectToUnified(MOCK_PROJECTS[4]));
projectTemplateRegistry.register('Google Drive SSOT MCP', adaptProjectToUnified(MOCK_PROJECTS[5]));

export { projectTemplateRegistry };
