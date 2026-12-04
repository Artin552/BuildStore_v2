// Контакты. Простейшая страница React: функция возвращает разметку, запросов и состояния здесь нет.
import { MailIcon } from '../components/Icons';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function ContactsPage() {
  useDocumentTitle('Контакты');

  return (
    <div className="container page-main">
      <h1 className="page-title">Контакты</h1>
      <p className="text-muted">BuildStore — учебный проект. По вопросам работы сайта пишите автору.</p>

      <article className="profile-card contact-card">
        <div className="profile-head">
          <h2>Артём Пронин</h2>
          <p className="text-muted">Автор проекта, разработчик</p>
        </div>
        <div className="profile-actions">
          <a className="btn btn-primary" href="https://t.me/Artin552" target="_blank" rel="noopener noreferrer">
            <MailIcon /> Написать в Telegram
          </a>
        </div>
      </article>
    </div>
  );
}
