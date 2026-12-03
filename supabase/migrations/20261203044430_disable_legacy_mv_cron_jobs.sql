set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- Estas vistas materializadas leen tablas heredadas *_old y la app actual no las consulta.
-- Se conservan las vistas y sus datos para inspección; solo se detiene el refresco periódico.
do $$
declare
  v_job record;
begin
  for v_job in
    select jobid
    from cron.job
    where jobname in (
      'refresh-raffle-stats',
      'refresh-taken-tickets',
      'refresh-top-buyers',
      'refresh-raffle-revenue'
    )
  loop
    perform cron.unschedule(v_job.jobid);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
