-- 워크숍 참가 주소(<subdomain>.<기본 도메인>). DNS 레코드와 Render 커스텀 도메인은 대시보드가 만들고 지운다.
alter table workshops add column subdomain varchar(40);
alter table workshops add column domain_status varchar(20);
alter table workshops add column domain_note varchar(200);
create unique index workshops_subdomain on workshops (subdomain);
