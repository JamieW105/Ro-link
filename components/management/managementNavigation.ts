import {
  Blocks,
  BriefcaseBusiness,
  CircleDollarSign,
  FileText,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  MessageSquare,
  OctagonX,
  Server,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { ManagementPermission } from "@/lib/management";

type ManagementSection = {
  name: string;
  href: string;
  description: string;
  icon: LucideIcon;
  permission: ManagementPermission;
  subpages?: {
    detail?: string;
    new?: string;
    edit?: string;
    submissions?: string;
  };
};

type ManagementGroup = {
  name: string;
  sections: ManagementSection[];
};

export const managementOverview = {
  name: "Overview",
  href: "/management",
  icon: LayoutDashboard,
};

const managementGroups: ManagementGroup[] = [
  {
    name: "Platform",
    sections: [
      {
        name: "Servers",
        href: "/management/servers",
        description: "Manage connected Discord servers and custom dashboards.",
        icon: Server,
        permission: "MANAGE_SERVERS",
      },
      {
        name: "Modules",
        href: "/management/modules",
        description: "Review marketplace modules and manage creators.",
        icon: Blocks,
        permission: "MANAGE_MODULES",
        subpages: { detail: "Module review" },
      },
      {
        name: "Blocking",
        href: "/management/blocking",
        description: "Manage the server blocklist.",
        icon: OctagonX,
        permission: "BLOCK_SERVERS",
      },
    ],
  },
  {
    name: "Website",
    sections: [
      {
        name: "Updates",
        href: "/management/posts",
        description: "Draft and publish release notes.",
        icon: FileText,
        permission: "POST_UPDATES",
        subpages: { new: "New update", edit: "Edit update" },
      },
      {
        name: "Site Banners",
        href: "/management/site-banners",
        description: "Schedule and manage site notices.",
        icon: Megaphone,
        permission: "MANAGE_RO_LINK",
      },
      {
        name: "Pricing Page",
        href: "/management/pricing",
        description: "Edit public pricing plans.",
        icon: CircleDollarSign,
        permission: "MANAGE_RO_LINK",
        subpages: { new: "New plan", edit: "Edit plan" },
      },
      {
        name: "Features Page",
        href: "/management/features",
        description: "Edit the public list of Ro-Link features.",
        icon: ListChecks,
        permission: "MANAGE_RO_LINK",
        subpages: { new: "New feature", edit: "Edit feature" },
      },
    ],
  },
  {
    name: "People & outreach",
    sections: [
      {
        name: "People",
        href: "/management/people",
        description: "Manage staff access and roles.",
        icon: UsersRound,
        permission: "MANAGE_RO_LINK",
      },
      {
        name: "Job Apps",
        href: "/management/jobs",
        description: "Post jobs and review applications.",
        icon: BriefcaseBusiness,
        permission: "POST_JOB_APPLICATION",
        subpages: { new: "New job", edit: "Edit job", submissions: "Submissions" },
      },
      {
        name: "DMs",
        href: "/management/dms",
        description: "Send bulk Discord DMs to Ro-Link users.",
        icon: MessageSquare,
        permission: "MANAGE_RO_LINK",
      },
    ],
  },
];

export function getManagementGroups(permissions: string[], owner: boolean) {
  if (owner || permissions.includes("MANAGE_RO_LINK")) return managementGroups;

  return managementGroups
    .map((group) => ({
      ...group,
      sections: group.sections.filter(({ permission }) => permissions.includes(permission)),
    }))
    .filter(({ sections }) => sections.length > 0);
}

export function getManagementSubpage(section: ManagementSection, pathname: string) {
  const segments = pathname.slice(section.href.length + 1).split("/");
  if (segments.length === 1) {
    return segments[0] === "new" && section.subpages?.new
      ? section.subpages.new
      : section.subpages?.detail;
  }
  if (segments[1] === "edit") return section.subpages?.edit;
  if (segments[1] === "submissions") return section.subpages?.submissions;
}
