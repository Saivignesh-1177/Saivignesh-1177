<p align="center"><img src="./assets/readme/header.png" width="100%" alt="Cloud Security Engineer. Build it. Automate it. Prove it's secure." /></p>

Five-plus years across AWS, Azure, GCP and Microsoft 365, from operating 30+ microservices and 500+ managed devices to securing regulated research data and governing cloud risk. I design the boundary, automate it, and keep the evidence that it held.

**Portfolio:** [saivignesh-1177.github.io/Saivignesh-1177/](https://saivignesh-1177.github.io/Saivignesh-1177/): selected work with measured results, capabilities and experience.  
**Interactive lab:** [try to breach it](https://saivignesh-1177.github.io/Saivignesh-1177/city/), or [play the attacker](https://saivignesh-1177.github.io/Saivignesh-1177/breach/) against a zero-trust lab replayed from recorded evidence.  
**Field notes:** [The Boundary](https://saivignesh-1177.github.io/Saivignesh-1177/journal/), articles and drawings from the labs.  
<sub>The interactive city, read by focus: [Cloud Security](https://saivignesh-1177.github.io/Saivignesh-1177/city/) · [Identity & Access](https://saivignesh-1177.github.io/Saivignesh-1177/iam/) · [Governance, Risk & Compliance](https://saivignesh-1177.github.io/Saivignesh-1177/grc/) · [DevSecOps](https://saivignesh-1177.github.io/Saivignesh-1177/devsecops/) · [Microsoft Cloud Security](https://saivignesh-1177.github.io/Saivignesh-1177/microsoft/)</sub>

## Measured results

| Project | Result | What was measured |
|---|---|---|
| [Huddlekey](https://github.com/Saivignesh-1177/huddlekey) | **0 / 10,000** | unauthorized allows when 10,000 random detokenize requests were checked against an independent oracle |
| [Rollguard](https://github.com/Saivignesh-1177/rollguard) | **26 / 26** | base-image findings fixed and confirmed by rescan in the docker-base demo, 31 seconds wall time |
| [k8s-zero-trust-platform](https://github.com/Saivignesh-1177/k8s-zero-trust-platform) | **14 / 15** | attacks blocked; the 15th, an operator running kubectl exec, is allowed by design and was detected |
| [aws-secure-landing-zone](https://github.com/Saivignesh-1177/aws-secure-landing-zone) | **39 / 39** | SCP evaluator cases pass: 23 calls denied, each by the expected statement, and 16 allowed |
| [rag-security-lab](https://github.com/Saivignesh-1177/rag-security-lab) | **16 → 0** | attacks that succeed: 16 of 16 on the naive pipeline, 0 of 16 on the hardened one, with 7 of 7 benign questions still answered |
| [control-evidence-engine](https://github.com/Saivignesh-1177/control-evidence-engine) | **8** | controls flagged as regressed between a baseline and a run 29 days later; the one that was fixed (CM-6) is shown too |
| [Security Field Manual](https://saivignesh-1177.github.io/field-manual/) | **59** | runbooks, each with trigger, commands, verification, rollback and the evidence to keep |

<sub>Copied from each repository's README Results section, where the date and machine of each run are stated.</sub>

<details open>
<summary><code>01 · IDENTITY</code> <b>Who may enter.</b> <i>Access is granted narrowly, reviewed on a schedule, and never stored as a secret.</i></summary>

`Least privilege` · `Access reviews` · `RBAC` · `ABAC` · `Managed identities` · `GitHub OIDC`

- Review identity and access assignments against least privilege, document exceptions, and run periodic access reviews with system owners.  
  ↳ *Practice · 2026–present*
- Built workload identity with no reusable credential: a managed identity scoped to a single secret, with a decoy secret that proves the boundary by returning 403.  
  ↳ [`azure-iam-zero-trust-lab`](https://github.com/Saivignesh-1177/azure-iam-zero-trust-lab)
- Removed stored secrets from delivery with GitHub OIDC; an ABAC condition limits the one role the pipeline may grant.  
  ↳ [`azure-iam-zero-trust-lab`](https://github.com/Saivignesh-1177/azure-iam-zero-trust-lab)
- Built an authorization layer for LLM agent tool calls: default deny, SSRF and path-sandbox checks, and an HMAC hash-chained audit log that pinpoints the first tampered record.  
  ↳ [`agent-guardrails`](https://github.com/Saivignesh-1177/agent-guardrails)

</details>

<details>
<summary><code>02 · NETWORK</code> <b>Where it may go.</b> <i>Boundaries default to deny, and configuration is held to a baseline.</i></summary>

`AWS` · `Azure` · `GCP` · `VPC` · `EC2` · `EKS` · `S3` · `RDS` · `Azure networking` · `Hardening baselines`

- Review compute, network and storage configuration against security baselines and carry each misconfiguration through remediation with its infrastructure owner.  
  ↳ *Practice · 2026–present*
- Designed, deployed and hardened Azure infrastructure (virtual machines, networking and storage) while reducing cost by 15%.  
  ↳ *Practice · 2023–25*
- Designed AWS architectures across EC2, EKS, VPC, S3 and RDS.  
  ↳ *Practice · 2020–22*

</details>

<details>
<summary><code>03 · WORKLOAD</code> <b>What it may run.</b> <i>Platforms are built as code and delivered by pipelines that are themselves controls.</i></summary>

`Terraform` · `Ansible` · `PowerShell` · `JSON templates` · `Docker` · `Kubernetes` · `OpenShift` · `Jenkins`

- Led a six-engineer team operating 30+ microservices through deployment, migration, maintenance and troubleshooting.  
  ↳ *Practice · 2020–22*
- Migrated microservices from Linux hosts to OpenShift, and from OpenShift to AWS.  
  ↳ *Practice · 2020–22*
- Automated infrastructure with Terraform and PowerShell, helping our six-person team cut manual effort by 40%.  
  ↳ *Practice · 2020–22*
- Automated Azure resource deployment and management with PowerShell and JSON templates, cutting manual effort on that work by 30%.  
  ↳ *Practice · 2023–25*
- Made the pipeline block on security: Bicep lint with security rules as errors, Checkov, Gitleaks across full history, and traceability tests.  
  ↳ [`azure-iam-zero-trust-lab`](https://github.com/Saivignesh-1177/azure-iam-zero-trust-lab)
- Built a GitHub Actions auditor with eight rules based on published GitHub Actions attack patterns, SARIF output for code scanning, and a CI that audits its own workflows.  
  ↳ [`gha-workflow-auditor`](https://github.com/Saivignesh-1177/gha-workflow-auditor)
- Built a model supply-chain scanner that inspects pickle, PyTorch and safetensors files without loading them, sends unknown imports to human review by default, and pins artifacts with a SHA-256 manifest.  
  ↳ [`model-supply-chain-scanner`](https://github.com/Saivignesh-1177/model-supply-chain-scanner)
- Built a zero-trust Kubernetes platform on kind with Kyverno admission, cosign-signed images, default-deny NetworkPolicy, least-privilege RBAC and an audit-log detector; of 15 real attacks, 14 were blocked and the one allowed by design was detected.  
  ↳ [`k8s-zero-trust-platform`](https://github.com/Saivignesh-1177/k8s-zero-trust-platform)

</details>

<details>
<summary><code>04 · DATA</code> <b>What it may read.</b> <i>Sensitive data stays classified and contained, on devices that are patched and compliant.</i></summary>

`Microsoft Defender` · `Data loss prevention` · `Security & Compliance Center` · `Microsoft 365` · `Intune` · `SCCM`

- Designed cloud-security solutions for regulated research data, improving secure onboarding of research workloads by 30%.  
  ↳ *Practice · 2025–26*
- Configured data loss prevention and threat-management policy in the Microsoft Security & Compliance Center.  
  ↳ *Practice · 2023–25*
- Administered Microsoft 365 (Exchange Online, SharePoint Online, OneDrive, Teams and Defender), improving the reliability of that Microsoft 365 environment by 20%.  
  ↳ *Practice · 2023–25*
- Ran SCCM and Intune across 500+ devices: deployment, patching, compliance enforcement and device policy.  
  ↳ *Practice · 2020–22*
- Built Huddlekey, an offline tokenization platform with an AI data firewall: keys open only when 3 of 5 custodians present shares, detokenization is default-deny and signed per request, and every decision is written to a tamper-evident Merkle ledger.  
  ↳ [`huddlekey`](https://github.com/Saivignesh-1177/huddlekey)

</details>

<details>
<summary><code>05 · DETECTION</code> <b>What we will see.</b> <i>Find the weakness before an attacker does; see the attempt when one comes.</i></summary>

`Vulnerability assessment` · `Risk analysis` · `Threat modelling` · `KQL` · `Dynatrace` · `Datadog` · `Grafana` · `Nagios`

- Ran vulnerability testing, risk analysis and security assessments of cloud infrastructure that reduced high-risk misconfiguration exposure by 25%.  
  ↳ *Practice · 2025–26*
- Assess vulnerability and configuration findings for risk and business impact, and track corrective action through validation and closure.  
  ↳ *Practice · 2026–present*
- Monitored for threats and supported incident response, helping the response team improve turnaround by 20%.  
  ↳ *Practice · 2025–26*
- Hardened cloud infrastructure and responded to security incidents alongside IT security.  
  ↳ *Practice · 2023–25*
- Threat-modelled with STRIDE and ran eight adversary-emulation scenarios; each finding was fixed and re-tested or formally risk-accepted.  
  ↳ [`azure-iam-zero-trust-lab`](https://github.com/Saivignesh-1177/azure-iam-zero-trust-lab)
- Wrote nine ATT&CK-mapped detections as code across Windows, Linux auditd and AWS CloudTrail; CI fails if any rule lacks a true-positive or true-negative fixture.  
  ↳ [`detection-engineering-lab`](https://github.com/Saivignesh-1177/detection-engineering-lab)
- Built a dependency-free prompt-injection firewall: text is normalised before nine OWASP-mapped rules, canary tokens catch system-prompt leaks, and CI fails if precision or recall drops below 0.90.  
  ↳ [`llm-injection-firewall`](https://github.com/Saivignesh-1177/llm-injection-firewall)
- Built a Terraform plan scanner with 13 AWS and Azure misconfiguration rules mapped to CIS, NIST SP 800-53 and ATT&CK; a suppression needs an expiry date and a reason, and findings reach code scanning as SARIF.  
  ↳ [`iac-misconfig-scanner`](https://github.com/Saivignesh-1177/iac-misconfig-scanner)
- Built a RAG security lab: 16 attacks across permission bypass, poisoning, data leakage, index tampering and cross-tenant leakage succeed every time against a naive pipeline and never against the hardened one, which still answers all 7 benign questions.  
  ↳ [`rag-security-lab`](https://github.com/Saivignesh-1177/rag-security-lab)

</details>

<details>
<summary><code>06 · EVIDENCE</code> <b>Proof that it held.</b> <i>Controls are mapped to requirements, tested, and recoverable, with evidence an assessor can trace.</i></summary>

`NIST-based controls` · `HIPAA-aligned practice` · `Control mapping` · `Audit evidence` · `Business continuity` · `Disaster recovery` · `Change management`

- Map cloud controls to policy and compliance requirements, identify gaps, and maintain risk records and audit evidence through remediation.  
  ↳ *Practice · 2026–present*
- Defined cybersecurity requirements and control mappings, increasing documented control coverage by 35%.  
  ↳ *Practice · 2025–26*
- Wrote security standards, runbooks and business-continuity and disaster-recovery procedures, contributing to a 30% improvement in audit readiness and resilience.  
  ↳ *Practice · 2025–26*
- Worked across IT, development, research and infrastructure teams on the security-review process, helping cut review delays by 25%.  
  ↳ *Practice · 2025–26*
- Implemented backup and disaster recovery for Azure resources, including SQL databases; data availability for those resources was maintained at 99.9%.  
  ↳ *Practice · 2023–25*
- Traced 31 NIST SP 800-53 controls from implementation to test, evidence and threat, with tests that fail the build when a threat loses its control.  
  ↳ [`azure-iam-zero-trust-lab`](https://github.com/Saivignesh-1177/azure-iam-zero-trust-lab)
- Built receipts: nine single-file checks for AI-built work, each with a self-test; no result is ever counted as a pass, and one tool proves that each check is able to fail.  
  ↳ [`receipts`](https://github.com/Saivignesh-1177/receipts)
- Built a control evidence engine that tests Azure, Entra ID and AWS snapshots against 12 NIST SP 800-53 controls and writes evidence with the SHA-256 of every input and a hash-chained run log, plus access reviews, expiring exceptions and drift.  
  ↳ [`control-evidence-engine`](https://github.com/Saivignesh-1177/control-evidence-engine)
- Wrote a System Security Plan for the Azure lab with 41 NIST SP 800-53 control statements traced to code and evidence, OSCAL generated in CI, and a POA&M, risk register, incident response and contingency plans, and a HIPAA crosswalk.  
  ↳ [`grc-ssp-package`](https://github.com/Saivignesh-1177/grc-ssp-package)

</details>

<p align="center"><img src="./assets/ledger.svg" width="100%" alt="Outcome figures as reported in professional practice" /></p>

<sub>Outcome figures as reported in professional practice, not live telemetry. Where a figure was a team result, the statement says so.</sub>

## Experience

| Period | Role | Scope |
|---|---|---|
| Jun 2026 – Present | **Cloud Security & GRC Analyst** | Configuration and access review, risk assessment, control mapping and audit evidence. |
| Apr 2025 – Apr 2026 | **Cybersecurity Engineer · Cloud Security Engineer** | Security architecture, assessment and response for regulated research data. |
| Apr 2023 – Mar 2025 | **Cloud Engineer** | Azure and Microsoft 365 infrastructure, automation, recovery and data protection. |
| Feb 2020 – Jun 2022 | **Microsoft Cloud Solution Engineer** | Microservices platforms, cloud migration, infrastructure as code and endpoint management. |

## Leadership

- Led a six-engineer team responsible for 30+ microservices.
- Mentored engineers on Azure, Microsoft 365 and automation.
- Led client engagement, risk mitigation and project delivery; our team maintained 95% client satisfaction.

**Open items**, stated plainly.

| ID | Item | Where |
|---|---|---|
| `EVD-008` | Azure Policy and Defender CSPM report captured as evidence | [`azure-iam-zero-trust-lab`](https://github.com/Saivignesh-1177/azure-iam-zero-trust-lab) |
| `EVD-010` | GitHub OIDC deployment run recorded | [`azure-iam-zero-trust-lab`](https://github.com/Saivignesh-1177/azure-iam-zero-trust-lab) |
| `EVD-011` | MFA enforcement evidence captured | [`azure-iam-zero-trust-lab`](https://github.com/Saivignesh-1177/azure-iam-zero-trust-lab) |

## Education

**Master of Artificial Intelligence, University of North Texas**: Cloud Computing · Networking · Computer Algorithms · Software Development with AI

**Certification:** Microsoft Certified: Cloud and AI Security Engineer Associate

## Contact

[linkedin.com/in/saivignesh-cloudsecurity](https://www.linkedin.com/in/saivignesh-cloudsecurity) · United States · open to relocation

---

<sub>Every statement cites its source: a period of professional practice or a public repository. Outcome figures are as reported in professional practice, not live telemetry. Generated from <code>profile.json</code> and <code>src/home.json</code>, the same sources as the site. Typefaces: Inter Tight and IBM Plex (SIL Open Font License), self-hosted. No trackers or third-party requests.</sub>
