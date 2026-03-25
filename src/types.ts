export interface User {
  id: string;
  email: string;
  name: string;
}

export interface LegalCase {
  id: string;
  userId: string;
  title: string;
  facts: string;
  issues: string[];
  jurisdiction: string;
  areaOfLaw: string;
  side: string;
  result: any;
  createdAt: string;
}
