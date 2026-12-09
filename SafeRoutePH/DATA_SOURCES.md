# SafeRoute PH - Data Sources

Last reviewed: 2026-12-08. The data itself lives in `data/*.json`; each record carries its own source and date.

| Organization | Used for | Resource |
|---|---|---|
| Cagayan de Oro City Government (CDRRMD page) | Verified 911 and CDRRMD mobile number, office address, Oro Rescue Facebook link | https://cagayandeoro.gov.ph/index.php/news/the-city-hall/the-departments-and-offices/96-city-disaster-risk-reduction-management-department.html |
| CDO CDRRMD | Local disaster information (link only) | https://cdrrmd.cagayandeoro.gov.ph/ |
| PAGASA | Weather and flood information (link only) | https://www.pagasa.dost.gov.ph/ |
| PAGASA CDO River Basin | River basin flood information (link only) | https://www.pagasa.dost.gov.ph/flood/cagayan-de-oro |
| PHIVOLCS | Earthquake and tsunami information (link only) | https://www.phivolcs.dost.gov.ph/ |
| HazardHunterPH | Location hazard assessment (link only) | https://hazardhunter.georisk.gov.ph/map |
| Philippine eHotlines | Hotline directory (link only) | https://ehotlines.e.gov.ph/ |
| OpenStreetMap | Map tiles and place search | https://www.openstreetmap.org/copyright |

## Not confirmed (shown as Unverified)

- CDRRMD landline (088) 853-9393 and email cdo.ororescue911@gmail.com: carried over from an earlier version, not found on the official pages checked. The CDRRMD page hides email addresses from automated readers, so this is a limitation of the check, not proof the address is wrong.

## Verification policy

Before adding an evacuation center or emergency facility, confirm: (1) official designation by the responsible authority, (2) exact location and coordinates, (3) capacity and accessibility, (4) hazards it serves, (5) current operational status, (6) date of verification. Facilities that fail this are shown as Unverified, only when the user opts in, and never as official.

Advisories may only be added with an https source URL and issue date. The app refuses to display any that lack them.

## Limitations

SafeRoute PH does not integrate live alert feeds, flood sensors, road closures or dispatch systems. Users should consult official authorities for current instructions.
